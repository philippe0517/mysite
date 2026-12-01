/* motor-cog-probe — Phase 0 statistics and synthetic demo data.
 * Pure functions; no timers, no network, no third-party libraries.
 */
(function (global) {
  'use strict';

  var MIN_VALID_RT = 100;

  function mean(values) {
    if (!values || !values.length) return null;
    var sum = 0;
    for (var i = 0; i < values.length; i += 1) sum += Number(values[i]);
    return sum / values.length;
  }

  function median(values) {
    if (!values || !values.length) return null;
    var sorted = values.map(Number).sort(function (a, b) { return a - b; });
    var mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) return sorted[mid];
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function sd(values) {
    if (!values || values.length < 2) return null;
    var m = mean(values);
    var sum = 0;
    for (var i = 0; i < values.length; i += 1) {
      var d = Number(values[i]) - m;
      sum += d * d;
    }
    return Math.sqrt(sum / (values.length - 1));
  }

  function numericRt(trial) {
    if (trial.rt_ms === '' || trial.rt_ms === null || trial.rt_ms === undefined) return null;
    var value = Number(trial.rt_ms);
    if (!Number.isFinite(value)) return null;
    return value;
  }

  function isPremature(trial) {
    return Number(trial.premature) === 1;
  }

  function isMiss(trial) {
    return Number(trial.miss) === 1;
  }

  function summarize(rts) {
    var clean = rts.filter(function (value) {
      return Number.isFinite(value) && value >= MIN_VALID_RT;
    });
    var n = clean.length;
    if (!n) {
      return { n_valid: 0, median_ms: null, mean_ms: null, sd_ms: null, cv: null };
    }
    var m = mean(clean);
    var s = sd(clean);
    return {
      n_valid: n,
      median_ms: median(clean),
      mean_ms: m,
      sd_ms: s,
      cv: (s !== null && m > 0) ? (s / m) : null
    };
  }

  function computeTaskStats(trials, task) {
    var formal = (trials || []).filter(function (trial) {
      return trial.task === task && Number(trial.is_practice) === 0;
    });

    if (task === 'srt') {
      var srtValid = formal.filter(function (trial) {
        return !isPremature(trial) && !isMiss(trial) && numericRt(trial) !== null;
      }).map(numericRt);
      var srtSummary = summarize(srtValid);
      return {
        task: 'srt',
        n: formal.length,
        n_valid: srtSummary.n_valid,
        median_ms: srtSummary.median_ms,
        mean_ms: srtSummary.mean_ms,
        sd_ms: srtSummary.sd_ms,
        cv: srtSummary.cv,
        omission: formal.filter(isMiss).length,
        commission: 0,
        premature: formal.filter(isPremature).length
      };
    }

    var go = formal.filter(function (trial) { return trial.stimulus_type === 'go'; });
    var nogo = formal.filter(function (trial) { return trial.stimulus_type === 'nogo'; });
    var goValid = go.filter(function (trial) {
      return !isPremature(trial) && !isMiss(trial) && numericRt(trial) !== null;
    }).map(numericRt);

    var gngSummary = summarize(goValid);
    return {
      task: 'gonogo',
      n: formal.length,
      n_go: go.length,
      n_nogo: nogo.length,
      n_valid: gngSummary.n_valid,
      median_ms: gngSummary.median_ms,
      mean_ms: gngSummary.mean_ms,
      sd_ms: gngSummary.sd_ms,
      cv: gngSummary.cv,
      omission: go.filter(isMiss).length,
      commission: nogo.filter(function (trial) {
        return numericRt(trial) !== null && !isPremature(trial);
      }).length,
      premature: formal.filter(isPremature).length
    };
  }

  function fmtMs(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return Math.round(Number(value)) + ' ms';
  }

  function fmtCv(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return Number(value).toFixed(3);
  }

  function measureRefreshHz(sampleMs) {
    return new Promise(function (resolve) {
      if (typeof requestAnimationFrame !== 'function') {
        resolve(60);
        return;
      }
      if (document.visibilityState === 'hidden') {
        resolve(60);
        return;
      }
      var times = [];
      var start = null;
      function frame(now) {
        if (start === null) start = now;
        times.push(now);
        if (now - start >= (sampleMs || 500)) {
          var deltas = [];
          for (var i = 1; i < times.length; i += 1) {
            var delta = times[i] - times[i - 1];
            if (delta > 0) deltas.push(delta);
          }
          var average = mean(deltas);
          resolve(average && average > 0 ? Math.max(1, Math.round(1000 / average)) : 60);
          return;
        }
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  }

  function deviceInfo() {
    var coarse = false;
    try {
      coarse = !!(global.matchMedia && global.matchMedia('(pointer: coarse)').matches);
    } catch (error) {
      coarse = false;
    }
    return {
      screen_w: (typeof screen !== 'undefined' && screen.width) ? screen.width : global.innerWidth,
      screen_h: (typeof screen !== 'undefined' && screen.height) ? screen.height : global.innerHeight,
      dpr: global.devicePixelRatio || 1,
      refresh_hz: 60,
      input_device: (navigator.maxTouchPoints > 0 && coarse) ? 'touch' : 'mouse',
      browser: navigator.userAgent || 'unknown'
    };
  }

  function browserLabel(userAgent) {
    var ua = String(userAgent || '');
    if (!ua) return '未知';
    if (/Firefox\//.test(ua)) return 'Gecko 内核';
    if (/Edg\//.test(ua) || /OPR\//.test(ua) || /Chrome\//.test(ua) || /Chromium\//.test(ua)) {
      return 'Chromium 内核';
    }
    if (/Safari\//.test(ua)) return 'WebKit 内核';
    return '未知内核';
  }

  function addSeconds(baseMs, seconds) {
    return new Date(baseMs + seconds * 1000).toISOString();
  }

  function generateDemoData() {
    var sessionId = 'DEMO-20261117-000000';
    var subjectId = 'DEMO-01';
    var startedMs = Date.now() - 8 * 60 * 1000;
    var startedAt = new Date(startedMs).toISOString();
    var trials = [];
    var seed = 7;
    function random() {
      seed |= 0;
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    var srtIndex = 0;
    for (var i = 1; i <= 35; i += 1) {
      srtIndex += 1;
      var srtPractice = i <= 5 ? 1 : 0;
      var srtRt = Math.round(318 + (i % 7) * 6 + random() * 28);
      var srtMiss = i === 20 ? 1 : 0;
      var srtPremature = (i === 2 || i === 28) ? 1 : 0;
      trials.push({
        subject_id: subjectId,
        session_id: sessionId,
        task: 'srt',
        trial_index: i,
        stimulus_type: 'go',
        is_practice: srtPractice,
        delay_ms: srtPremature ? '' : Math.round(800 + random() * 1200),
        rt_ms: (srtMiss || srtPremature) ? '' : srtRt,
        correct: (srtMiss || srtPremature) ? 0 : 1,
        premature: srtPremature,
        miss: srtMiss,
        data_source: 'synthetic',
        timestamp: addSeconds(startedMs, srtIndex * 3)
      });
    }

    var types = ['go', 'go', 'go', 'nogo', 'nogo'];
    var formalTypes = [];
    for (var g = 0; g < 28; g += 1) formalTypes.push('go');
    for (var n = 0; n < 12; n += 1) formalTypes.push('nogo');
    for (var s = formalTypes.length - 1; s > 0; s -= 1) {
      var j = Math.floor(random() * (s + 1));
      var tmp = formalTypes[s];
      formalTypes[s] = formalTypes[j];
      formalTypes[j] = tmp;
    }
    var allTypes = types.concat(formalTypes);
    var gngClock = 35 * 3 + 5;
    for (var k = 0; k < allTypes.length; k += 1) {
      var trialIndex = k + 1;
      var isPractice = k < 5 ? 1 : 0;
      var type = allTypes[k];
      var press = type === 'go';
      var gngMiss = (type === 'go' && trialIndex === 31) ? 1 : 0;
      var gngPremature = (type === 'go' && trialIndex === 24) ? 1 : 0;
      var gngCommission = (type === 'nogo' && trialIndex === 17) ? 1 : 0;
      var gngPress = (type === 'nogo' && trialIndex === 38) ? 1 : 0;
      var responded = type === 'go' ? (!gngMiss && !gngPremature) : (gngCommission === 1 || gngPress === 1);
      var rt = responded ? Math.round(300 + random() * 65) : '';
      var correct = type === 'go' ? (gngMiss || gngPremature ? 0 : 1) : (responded ? 0 : 1);
      trials.push({
        subject_id: subjectId,
        session_id: sessionId,
        task: 'gonogo',
        trial_index: trialIndex,
        stimulus_type: type,
        is_practice: isPractice,
        delay_ms: gngPremature ? '' : Math.round(800 + random() * 1200),
        rt_ms: rt,
        correct: correct,
        premature: gngPremature,
        miss: gngMiss,
        data_source: 'synthetic',
        timestamp: addSeconds(startedMs, gngClock + trialIndex * 2.6)
      });
    }

    function normal() {
      var u = Math.max(random(), 1e-9);
      var v = random();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }

    var pointingTrials = [];
    var pointingClicks = [];
    var pointClock = gngClock + allTypes.length * 2.6 + 5;
    for (var p = 1; p <= 30; p += 1) {
      var pointPractice = p <= 5 ? 1 : 0;
      var targetX = Math.round(200 + random() * 1520);
      var targetY = Math.round(180 + random() * 720);
      var biasX = (pointPractice ? 2 : 4) + normal() * 18;
      var biasY = -2 + normal() * 18;
      var pointHit = Math.hypot(biasX, biasY) <= 30 ? 1 : 0;
      var pointRt = Math.round(520 + random() * 260);
      var pointPath = Math.round(180 + random() * 700);
      var pointStamp = addSeconds(startedMs, pointClock + p * 2.2);
      pointingTrials.push({
        subject_id: subjectId,
        session_id: sessionId,
        task: 'pointing',
        trial_index: p,
        stimulus_type: 'target',
        is_practice: pointPractice,
        delay_ms: 0,
        rt_ms: pointRt,
        correct: pointHit,
        premature: 0,
        miss: 0,
        data_source: 'synthetic',
        timestamp: pointStamp
      });
      pointingClicks.push({
        subject_id: subjectId,
        session_id: sessionId,
        task: 'pointing',
        trial_index: p,
        condition: 'pointing',
        target_x: targetX,
        target_y: targetY,
        target_r: 30,
        click_x: Math.round((targetX + biasX) * 100) / 100,
        click_y: Math.round((targetY + biasY) * 100) / 100,
        offset_x: Math.round(biasX * 100) / 100,
        offset_y: Math.round(biasY * 100) / 100,
        hit: pointHit,
        rt_ms: pointRt,
        movement_time_ms: pointRt,
        path_length_px: pointPath,
        data_source: 'synthetic'
      });
    }
    trials = trials.concat(pointingTrials);

    var fittsDefs = [
      { name: 'A300_W40', A: 300, W: 40 },
      { name: 'A300_W80', A: 300, W: 80 },
      { name: 'A600_W40', A: 600, W: 40 },
      { name: 'A600_W80', A: 600, W: 80 }
    ];
    var fittsSequence = [
      fittsDefs[0], fittsDefs[1], fittsDefs[2], fittsDefs[3], fittsDefs[0]
    ];
    var fittsFormal = [];
    fittsDefs.forEach(function (condition) {
      for (var c = 0; c < 10; c += 1) fittsFormal.push(condition);
    });
    for (var fs = fittsFormal.length - 1; fs > 0; fs -= 1) {
      var fj = Math.floor(random() * (fs + 1));
      var ftmp = fittsFormal[fs];
      fittsFormal[fs] = fittsFormal[fj];
      fittsFormal[fj] = ftmp;
    }
    fittsSequence = fittsSequence.concat(fittsFormal);

    var fittsTrials = [];
    var fittsClicks = [];
    var fittsClock = pointClock + 31 * 2.2 + 5;
    fittsSequence.forEach(function (condition, index) {
      var trialIndex = index + 1;
      var isPractice = trialIndex <= 5 ? 1 : 0;
      var id = Math.log2(condition.A / condition.W + 1);
      var mt = Math.round(180 + 110 * id + normal() * 34);
      var targetX = Math.round(400 + random() * 1100);
      var targetY = Math.round(180 + random() * 650);
      var clickX = targetX + Math.round(normal() * 3);
      var clickY = targetY + Math.round(normal() * 3);
      var stamp = addSeconds(startedMs, fittsClock + trialIndex * 2.4);
      fittsTrials.push({
        subject_id: subjectId,
        session_id: sessionId,
        task: 'fitts',
        trial_index: trialIndex,
        stimulus_type: 'target',
        is_practice: isPractice,
        delay_ms: 0,
        rt_ms: mt,
        correct: 1,
        premature: 0,
        miss: 0,
        data_source: 'synthetic',
        timestamp: stamp
      });
      fittsClicks.push({
        subject_id: subjectId,
        session_id: sessionId,
        task: 'fitts',
        trial_index: trialIndex,
        condition: condition.name,
        target_x: targetX,
        target_y: targetY,
        target_r: condition.W / 2,
        click_x: clickX,
        click_y: clickY,
        offset_x: clickX - targetX,
        offset_y: clickY - targetY,
        hit: 1,
        rt_ms: mt,
        movement_time_ms: mt,
        path_length_px: Math.round(condition.A + Math.abs(normal()) * 80),
        data_source: 'synthetic'
      });
    });
    trials = trials.concat(fittsTrials);

    var trackingTrajectoryRows = [];
    var trackingStart = startedMs + (fittsClock + 47 * 2.4 + 5) * 1000;
    for (var tt = 0; tt <= 30000; tt += 20) {
      var phase = 2 * Math.PI * tt / 6000;
      var tx = 960 + 470 * Math.sin(phase);
      var ty = 540 + 260 * Math.sin(2 * phase + Math.PI / 3);
      var cx = tx + normal() * 16;
      var cy = ty + normal() * 16;
      trackingTrajectoryRows.push({
        subject_id: subjectId, session_id: sessionId, task: 'tracking',
        trial_index: 1, sample_index: tt / 20, t_ms: tt,
        x: Math.round(cx * 10) / 10, y: Math.round(cy * 10) / 10,
        data_source: 'synthetic'
      });
      trackingTrajectoryRows.push({
        subject_id: subjectId, session_id: sessionId, task: 'tracking_target',
        trial_index: 1, sample_index: tt / 20, t_ms: tt,
        x: Math.round(tx * 10) / 10, y: Math.round(ty * 10) / 10,
        data_source: 'synthetic'
      });
    }
    trials.push({
      subject_id: subjectId, session_id: sessionId, task: 'tracking',
      trial_index: 1, stimulus_type: 'tracking', is_practice: 0,
      delay_ms: 0, rt_ms: '', correct: 1, premature: 0, miss: 0,
      data_source: 'synthetic', timestamp: new Date(trackingStart + 30000).toISOString()
    });

    var meta = {
      subject_id: subjectId,
      session_id: sessionId,
      started_at: startedAt,
      screen_w: 1920,
      screen_h: 1080,
      dpr: 1,
      refresh_hz: 60,
      input_device: 'mouse',
      browser: 'Synthetic demo',
      kss: 5,
      sleep_hours: 7.5,
      caffeine_mg: 0,
      data_version: '1.4',
      data_source: 'synthetic'
    };

    return { meta: meta, trials: trials, clicks: pointingClicks.concat(fittsClicks), trajectories: trackingTrajectoryRows };
  }

  global.Stats = {
    mean: mean,
    median: median,
    sd: sd,
    computeTaskStats: computeTaskStats,
    measureRefreshHz: measureRefreshHz,
    deviceInfo: deviceInfo,
    browserLabel: browserLabel,
    generateDemoData: generateDemoData,
    fmtMs: fmtMs,
    fmtCv: fmtCv
  };
})(window);
