/* motor-cog-probe — Phase 0 application controller.
 * Local-only; no network, no third-party libraries, no timers.
 */
(function (global) {
  'use strict';

  var device = null;
  var els = {};

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function sanitizeSubject(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .trim()
      .slice(0, 24);
  }

  function showStorageWarning() {
    if (els.storageBanner) els.storageBanner.classList.remove('hidden');
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    var date = new Date(iso);
    if (isNaN(date.getTime())) return String(iso);
    return date.toLocaleString('zh-CN', { hour12: false });
  }

  function pct(part, total) {
    if (!total) return '—';
    return (100 * Number(part) / Number(total)).toFixed(1) + '%';
  }

  function requestFullscreen() {
    if (document.fullscreenElement) return;
    var element = document.documentElement;
    if (element.requestFullscreen) {
      var result = element.requestFullscreen();
      // 用户拒绝全屏授权不是错误状态：应用以普通窗口继续运行，故静默处理。
      if (result && typeof result.catch === 'function') result.catch(function () {});
    }
  }

  function exitFullscreen() {
    if (document.fullscreenElement && document.exitFullscreen) {
      var result = document.exitFullscreen();
      if (result && typeof result.catch === 'function') result.catch(function () {});
    }
  }

  function showScreen(target) {
    [els.consentScreen, els.homeScreen, els.taskScreen, els.resultsScreen].forEach(function (screen) {
      if (screen) screen.classList.add('hidden');
    });
    if (target) target.classList.remove('hidden');
  }

  function renderDevice() {
    if (!els.deviceInfo || !device) return;
    els.deviceInfo.innerHTML =
      '<div><span>屏幕</span><strong>' + escapeHtml(device.screen_w + ' × ' + device.screen_h) + '</strong></div>' +
      '<div><span>DPR</span><strong>' + escapeHtml(device.dpr) + '</strong></div>' +
      '<div><span>刷新率（实测）</span><strong>' + escapeHtml(device.refresh_hz + ' Hz') + '</strong></div>' +
      '<div><span>输入</span><strong>' + escapeHtml(device.input_device) + '</strong></div>' +
      '<div><span>浏览器</span><strong>' + escapeHtml(Stats.browserLabel(device.browser)) + '</strong></div>';
  }

  function loadProfile() {
    var profile = Storage.getProfile();
    if (!profile) return;
    if (profile.subject_id) els.subjectId.value = profile.subject_id;
    if (profile.kss !== undefined) els.kss.value = profile.kss;
    if (profile.sleep_hours !== undefined) els.sleepHours.value = profile.sleep_hours;
    if (profile.caffeine_mg !== undefined) els.caffeineMg.value = profile.caffeine_mg;
  }

  function updateStartEnabled() {
    var consent = els.consentCheck.checked;
    var kss = Number(els.kss.value);
    var sleep = Number(els.sleepHours.value);
    var caffeine = els.caffeineMg.value === '' ? 0 : Number(els.caffeineMg.value);
    var subject = sanitizeSubject(els.subjectId.value);
    var validKss = Number.isInteger(kss) && kss >= 1 && kss <= 9;
    var validSleep = Number.isFinite(sleep) && sleep >= 0 && sleep <= 24;
    var validCaffeine = Number.isFinite(caffeine) && caffeine >= 0 && caffeine <= 1000;
    var validSubject = subject.length > 0 || els.subjectId.value.trim().length === 0;
    els.startBtn.disabled = !(consent && validKss && validSleep && validCaffeine && validSubject);
  }

  function metaRows(meta, includeSource) {
    if (!meta) return '';
    var rows = [
      ['被试编号', meta.subject_id],
      ['会话编号', meta.session_id],
      ['开始时间', fmtDate(meta.started_at)],
      ['KSS 困倦', meta.kss],
      ['昨夜睡眠', meta.sleep_hours + ' h'],
      ['咖啡因', meta.caffeine_mg + ' mg'],
      ['输入设备', meta.input_device],
      ['刷新率', meta.refresh_hz + ' Hz']
    ];
    if (includeSource) rows.push(['数据来源', meta.data_source]);
    return rows.map(function (row) {
      return '<div><span>' + escapeHtml(row[0]) + '</span><strong>' + escapeHtml(row[1]) + '</strong></div>';
    }).join('');
  }

  function countCard(label, value, note) {
    return '<div class="count-card"><span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(value) +
      '</strong><small>' + escapeHtml(note || '') + '</small></div>';
  }

  function renderHome() {
    var meta = Storage.getMeta();
    var c = Storage.counts();
    var complete = Storage.isComplete();

    els.homeMeta.innerHTML = metaRows(meta, false);
    els.homeCounts.innerHTML =
      countCard('设备校准', c.calibration + ' / 5', '点击记录 ' + Storage.getClicks().length + ' 条') +
      countCard('SRT 正式', c.srtFormal + ' / 30', '练习 ' + c.srtPractice + ' / 5') +
      countCard('Go/No-Go 正式', c.gngFormal + ' / 40', '练习 ' + c.gngPractice + ' / 5') +
      countCard('指向正式', c.pointingFormal + ' / 25', '练习 ' + c.pointingPractice + ' / 5') +
      countCard('Fitts 正式', c.fittsFormal + ' / 40', '练习 ' + c.fittsPractice + ' / 5') +
      countCard('追踪正式', c.trackingFormal + ' / 1', '30 秒 Lissajous') +
      countCard('Stroop 正式', c.stroopFormal + ' / 30', '练习 ' + c.stroopPractice + ' / 4') +
      countCard('2-back 正式', c.nbackFormal + ' / 24', '练习 ' + c.nbackPractice + ' / 4');

    els.continueBtn.classList.toggle('hidden', complete);
    els.continueBtn.textContent = c.total > 0 ? '继续实验' : '开始实验';
    els.viewResultsBtn.classList.toggle('hidden', !complete);
    els.homeExportPanel.classList.add('hidden');
    els.homeExportBtn.classList.remove('hidden');
    els.demoBtn.classList.remove('hidden');
    els.clearBtn.classList.remove('hidden');
    els.newSessionBtn.classList.remove('hidden');
  }

  function showConsent() {
    document.body.classList.remove('demo');
    els.demoBanner.classList.add('hidden');
    showScreen(els.consentScreen);
    loadProfile();
    els.consentCheck.checked = false;
    renderDevice();
    updateStartEnabled();
    exitFullscreen();
  }

  function showHome() {
    if (!Storage.hasSession()) {
      showConsent();
      return;
    }
    document.body.classList.remove('demo');
    els.demoBanner.classList.add('hidden');
    showScreen(els.homeScreen);
    renderHome();
    exitFullscreen();
  }

  function showTaskScreen() {
    document.body.classList.remove('demo');
    els.demoBanner.classList.add('hidden');
    showScreen(els.taskScreen);
    Tasks.resume(onAllDone);
  }

  function startNewSession() {
    if (els.startBtn.disabled) return;
    if (Storage.hasSession()) {
      if (!window.confirm('开始新实验会清空当前会话的本机数据（校准、试次与点击记录）。是否继续？')) return;
    }

    var kss = Number(els.kss.value);
    var sleep = Number(els.sleepHours.value);
    var caffeine = els.caffeineMg.value === '' ? 0 : Number(els.caffeineMg.value);
    var subject = sanitizeSubject(els.subjectId.value) || Storage.newSubjectId();
    var meta = {
      subject_id: subject,
      session_id: Storage.newSessionId(),
      started_at: new Date().toISOString(),
      screen_w: device.screen_w,
      screen_h: device.screen_h,
      dpr: device.dpr,
      refresh_hz: device.refresh_hz,
      input_device: device.input_device,
      // 只保存内核标签，不保存完整 UA，减少设备指纹信息。
      browser: Stats.browserLabel(device.browser),
      kss: kss,
      sleep_hours: sleep,
      caffeine_mg: caffeine,
      data_version: '1.5',
      data_source: 'real'
    };

    Storage.startSession(meta);
    Storage.saveProfile({
      subject_id: subject,
      kss: kss,
      sleep_hours: sleep,
      caffeine_mg: caffeine
    });
    els.subjectId.value = subject;
    requestFullscreen();
    showTaskScreen();
  }

  function continueExperiment() {
    if (!Storage.hasSession()) {
      showConsent();
      return;
    }
    requestFullscreen();
    showTaskScreen();
  }

  function onAllDone() {
    showResults(Storage.getTrials(), Storage.getMeta(), false, Storage.getClicks(), Storage.getTrajectories());
  }

  function metric(label, value) {
    return '<div class="metric"><span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(value) + '</strong></div>';
  }

  function resultCard(title, note, rows) {
    return '<article class="result-card"><h2>' + escapeHtml(title) + '</h2>' +
      '<p class="result-note">' + escapeHtml(note) + '</p>' + rows.join('') + '</article>';
  }

  function figureCard(id, title, note) {
    return '<figure class="figure-card"><figcaption>' + escapeHtml(title) + '</figcaption>' +
      '<canvas id="' + escapeHtml(id) + '" aria-label="' + escapeHtml(title) + '"></canvas>' +
      '<p>' + escapeHtml(note) + '</p></figure>';
  }

  function showResults(trials, meta, demo, clicks, trajectories) {
    var srt = Stats.computeTaskStats(trials, 'srt');
    var gng = Stats.computeTaskStats(trials, 'gonogo');
    var pointing = Pointing.compute(clicks || [], trials);
    var fitts = Fitts.compute(clicks || [], trials);
    var tracking = Tracking.compute(trajectories || []);

    showScreen(els.resultsScreen);
    document.body.classList.toggle('demo', !!demo);
    els.demoBanner.classList.toggle('hidden', !demo);
    els.resultsSource.textContent = demo
      ? '数据来源：synthetic（仿真，仅用于验证管线；不写入本机会话）'
      : '数据来源：real（本机采集；未上传、未联网）';
    els.resultsMeta.innerHTML = metaRows(meta, true);

    var srtRows = [
      metric('有效反应', srt.n_valid + ' / ' + srt.n),
      metric('中位 RT', Stats.fmtMs(srt.median_ms)),
      metric('平均 RT', Stats.fmtMs(srt.mean_ms)),
      metric('标准差', Stats.fmtMs(srt.sd_ms)),
      metric('RT-CV', Stats.fmtCv(srt.cv)),
      metric('漏按', srt.omission + ' 次（' + pct(srt.omission, srt.n) + '）'),
      metric('抢按', srt.premature + ' 次（' + pct(srt.premature, srt.n) + '）')
    ];
    var gngRows = [
      metric('有效 Go 反应', gng.n_valid + ' / ' + gng.n_go),
      metric('Go / No-Go 试次', gng.n_go + ' / ' + gng.n_nogo),
      metric('中位 RT', Stats.fmtMs(gng.median_ms)),
      metric('平均 RT', Stats.fmtMs(gng.mean_ms)),
      metric('标准差', Stats.fmtMs(gng.sd_ms)),
      metric('RT-CV', Stats.fmtCv(gng.cv)),
      metric('漏按', gng.omission + ' 次（' + pct(gng.omission, gng.n_go) + '）'),
      metric('误按', gng.commission + ' 次（' + pct(gng.commission, gng.n_nogo) + '）')
    ];

    els.resultCards.innerHTML =
      resultCard('简单反应时（SRT）', '正式试次 · 仅统计 RT ≥ 100 ms 的有效反应', srtRows) +
      resultCard('Go / No-Go', '正式试次 · Go 反应时仅统计有效试次', gngRows);

    if (pointing.n) {
      var pointRows = [
        metric('命中率', pointing.hits + ' / ' + pointing.n + '（' + pct(pointing.hits, pointing.n) + '）'),
        metric('系统偏差大小', Pointing.fmtPx(pointing.bias_mag)),
        metric('偏差方向角', Pointing.fmtDeg(pointing.bias_angle_deg) + '（0°=右，90°=下）'),
        metric('随机误差 RMS', Pointing.fmtPx(pointing.radial_rms)),
        metric('95% 椭圆 2σ', Pointing.fmtPx(pointing.ellipse.rx) + ' × ' + Pointing.fmtPx(pointing.ellipse.ry)),
        metric('落点样本', pointing.n + '（含落空）')
      ];
      els.pointingResults.innerHTML =
        '<div class="results-subhead"><h2>指向精度（Pointing）</h2>' +
        '<p>正式 ' + pointing.n + ' 次 · 坐标原点为目标中心 · Y 轴向下为正</p></div>' +
        '<div class="result-grid pointing-grid">' +
        resultCard('指向精度（Pointing）', '正式试次 · 落点含落空；系统偏差与随机误差均按全部落点计算', pointRows) +
        '</div>' +
        '<div class="figure-grid">' +
        figureCard('pointingScatterCanvas', '落点散点图', '绿色为命中，红色为落空；虚线圆为目标半径 30 px。') +
        figureCard('pointingEllipseCanvas', '95% 置信椭圆（2σ）', '黄色虚线为样本协方差的 2σ 椭圆；叉号为落点均值。') +
        figureCard('pointingHeatmapCanvas', '核密度热力图', '高斯核相对密度；颜色越亮表示落点越集中。') +
        figureCard('pointingDriftCanvas', '三分段落点均值漂移', '按正式试次顺序等分为三段，分别给出 X/Y 平均偏移。') +
        '</div>';
      Pointing.drawAll(pointing);
    } else {
      els.pointingResults.innerHTML =
        '<div class="results-subhead"><h2>指向精度（Pointing）</h2></div>' +
        '<p class="empty-note">尚无正式指向试次；完成指向任务后此处显示四张图。</p>';
    }

    if (fitts.n) {
      var fittsRows = [
        metric('有效试次', fitts.n + ' / 40'),
        metric('吞吐量 TP', Fitts.fmt(fitts.tp, 2) + ' bit/s'),
        metric('MT–ID 回归 R²', Fitts.fmt(fitts.r2, 3)),
        metric('斜率 / 截距', Fitts.fmt(fitts.slope, 1) + ' ms/bit / ' + Fitts.fmt(fitts.intercept, 0) + ' ms'),
        metric('剔除：落空', fitts.excluded_miss + ' 次'),
        metric('剔除：MT < 100 ms', fitts.excluded_fast + ' 次')
      ];
      els.fittsResults.innerHTML =
        '<div class="results-subhead"><h2>Fitts 指向时间</h2>' +
        '<p>2 距离 × 2 宽度 · 正式 40 次 · ID = log2(A/W + 1)</p></div>' +
        '<div class="result-grid pointing-grid">' +
        resultCard('Fitts 指向时间', '仅统计命中且 MT ≥ 100 ms 的正式试次；TP 使用秒制 MT', fittsRows) +
        '</div>' +
        '<div class="figure-grid">' +
        figureCard('fittsRegressionCanvas', 'MT–ID 散点与线性回归', '颜色对应四种 A×W 条件；白色线为最小二乘回归。') +
        figureCard('fittsBoxCanvas', '各条件 MT 箱线图', '箱体为四分位距，中线为中位数；散点为单次试次。') +
        '</div>';
      Fitts.drawAll(fitts);
    } else {
      els.fittsResults.innerHTML =
        '<div class="results-subhead"><h2>Fitts 指向时间</h2></div>' +
        '<p class="empty-note">尚无有效正式 Fitts 试次；剔除落空 ' + fitts.excluded_miss +
        ' 次、MT 小于 100 ms ' + fitts.excluded_fast + ' 次。完成有效正式试次后此处显示回归与箱线图。</p>';
    }

    if (tracking.n) {
      var trackingRows = [
        metric('目标内时间占比', Tracking.fmtPct(tracking.in_target)),
        metric('平均距离误差', Tracking.fmtPx(tracking.mean_error)),
        metric('互相关滞后', Tracking.fmtMs(tracking.lag_ms)),
        metric('采样时长', (tracking.duration / 1000).toFixed(1) + ' s'),
        metric('目标半径', tracking.target_radius + ' px')
      ];
      els.trackingResults.innerHTML =
        '<div class="results-subhead"><h2>持续追踪</h2>' +
        '<p>Lissajous 目标 · 周期 6 s · 30 s · 鼠标跟随</p></div>' +
        '<div class="result-grid pointing-grid">' +
        resultCard('持续追踪', '目标内占比与平均误差按 10 ms 时间网格计算；滞后为 X 向互相关峰值', trackingRows) +
        '</div>' +
        '<div class="figure-grid">' +
        figureCard('trackingErrorCanvas', '追踪误差曲线', '绿色为鼠标到目标的距离；黄色虚线为目标半径 40 px。') +
        '</div>';
      Tracking.drawError('trackingErrorCanvas', tracking);
    } else {
      els.trackingResults.innerHTML =
        '<div class="results-subhead"><h2>持续追踪</h2></div>' +
        '<p class="empty-note">尚无正式追踪数据；完成 30 秒追踪后此处显示误差曲线。</p>';
    }

    // Stroop：仅统计正式试次；干扰效应 = 不一致平均 RT − 一致平均 RT（只含答对试次的 RT）。
    var stroopFormal = (trials || []).filter(function (row) {
      return row.task === 'stroop' && Number(row.is_practice) === 0;
    });
    if (stroopFormal.length) {
      function stroopMeanRt(rows) {
        if (!rows.length) return null;
        var sum = 0;
        rows.forEach(function (row) { sum += Number(row.rt_ms); });
        return sum / rows.length;
      }
      var stroopCorrect = stroopFormal.filter(function (row) { return Number(row.correct) === 1 && row.rt_ms !== '' && row.rt_ms !== null; });
      var stroopCongruent = stroopCorrect.filter(function (row) { return String(row.stimulus_type).indexOf('congruent-') === 0; });
      var stroopIncongruent = stroopCorrect.filter(function (row) { return String(row.stimulus_type).indexOf('incongruent-') === 0; });
      var congruentRt = stroopMeanRt(stroopCongruent);
      var incongruentRt = stroopMeanRt(stroopIncongruent);
      var stroopRows = [
        metric('正确率', stroopCorrect.length + ' / ' + stroopFormal.length + '（' + pct(stroopCorrect.length, stroopFormal.length) + '）'),
        metric('一致条件平均 RT', congruentRt === null ? '—' : Fitts.fmt(congruentRt, 0) + ' ms（n=' + stroopCongruent.length + '）'),
        metric('不一致条件平均 RT', incongruentRt === null ? '—' : Fitts.fmt(incongruentRt, 0) + ' ms（n=' + stroopIncongruent.length + '）'),
        metric('Stroop 干扰效应', congruentRt === null || incongruentRt === null ? '—' : Fitts.fmt(incongruentRt - congruentRt, 0) + ' ms'),
        metric('正式试次', stroopFormal.length + ' / 30')
      ];
      els.stroopResults.innerHTML =
        '<div class="results-subhead"><h2>Stroop 色词干扰</h2>' +
        '<p>词义与墨色一致 / 不一致 · RT 仅统计答对试次</p></div>' +
        '<div class="result-grid pointing-grid">' +
        resultCard('Stroop 色词干扰', '干扰效应为不一致与一致条件的平均反应时之差；RT 剔除答错与超时试次', stroopRows) +
        '</div>';
    } else {
      els.stroopResults.innerHTML =
        '<div class="results-subhead"><h2>Stroop 色词干扰</h2></div>' +
        '<p class="empty-note">尚无正式 Stroop 试次；完成任务六后此处显示干扰效应。</p>';
    }

    // 2-back：正确率与响应 RT；超时未响应记 miss 并计入正确率分母。
    var nbackFormal = (trials || []).filter(function (row) {
      return row.task === 'nback' && Number(row.is_practice) === 0;
    });
    if (nbackFormal.length) {
      var nbackCorrect = nbackFormal.filter(function (row) { return Number(row.correct) === 1; });
      var nbackResponded = nbackCorrect.filter(function (row) { return row.rt_ms !== '' && row.rt_ms !== null; });
      var nbackRtSum = 0;
      nbackResponded.forEach(function (row) { nbackRtSum += Number(row.rt_ms); });
      var nbackMatch = nbackFormal.filter(function (row) { return row.stimulus_type === 'match'; }).length;
      var nbackTimeout = nbackFormal.filter(function (row) { return row.rt_ms === '' || row.rt_ms === null; }).length;
      var nbackRows = [
        metric('正确率', nbackCorrect.length + ' / ' + nbackFormal.length + '（' + pct(nbackCorrect.length, nbackFormal.length) + '）'),
        metric('正确响应平均 RT', nbackResponded.length ? Fitts.fmt(nbackRtSum / nbackResponded.length, 0) + ' ms' : '—'),
        metric('match 试次', nbackMatch + ' · mismatch ' + (nbackFormal.length - nbackMatch)),
        metric('超时未响应', nbackTimeout + ' 次'),
        metric('正式试次', nbackFormal.length + ' / 24')
      ];
      els.nbackResults.innerHTML =
        '<div class="results-subhead"><h2>2-back 工作记忆</h2>' +
        '<p>当前字母与往前第 2 个比较 · 超时未响应计入错误</p></div>' +
        '<div class="result-grid pointing-grid">' +
        resultCard('2-back 工作记忆', '正确率含超时；RT 仅统计答对且在窗口内响应的试次', nbackRows) +
        '</div>';
    } else {
      els.nbackResults.innerHTML =
        '<div class="results-subhead"><h2>2-back 工作记忆</h2></div>' +
        '<p class="empty-note">尚无正式 2-back 试次；完成任务七后此处显示正确率与 RT。</p>';
    }

    els.resultsExportBtn.classList.toggle('hidden', !!demo);
    els.resultsExportPanel.classList.add('hidden');
    exitFullscreen();
  }

  function showDemo() {
    var demoData = Stats.generateDemoData();
    showResults(demoData.trials, demoData.meta, true, demoData.clicks, demoData.trajectories);
  }

  function togglePanel(panel) {
    if (!panel) return;
    panel.classList.toggle('hidden');
  }

  function clearAllData() {
    if (!window.confirm('确定清空本机所有实验数据（含被试编号、共识状态与全部试次）？此操作不可撤销。')) return;
    Storage.clearAll();
    location.reload();
  }

  function onFirstPointer(event) {
    if (!device) return;
    var next = event.pointerType === 'touch' ? 'touch' : 'mouse';
    if (device.input_device === next) return;
    device.input_device = next;
    renderDevice();
    if (Storage.hasSession()) Storage.updateMeta({ input_device: next });
  }

  function bind() {
    els.consentCheck.addEventListener('change', updateStartEnabled);
    [els.subjectId, els.kss, els.sleepHours, els.caffeineMg].forEach(function (input) {
      input.addEventListener('input', updateStartEnabled);
      input.addEventListener('change', updateStartEnabled);
    });

    els.startBtn.addEventListener('click', startNewSession);
    els.continueBtn.addEventListener('click', continueExperiment);
    els.viewResultsBtn.addEventListener('click', function () {
      showResults(Storage.getTrials(), Storage.getMeta(), false, Storage.getClicks(), Storage.getTrajectories());
    });
    els.newSessionBtn.addEventListener('click', function () {
      showConsent();
    });
    els.homeExportBtn.addEventListener('click', function () {
      togglePanel(els.homeExportPanel);
    });
    els.resultsExportBtn.addEventListener('click', function () {
      togglePanel(els.resultsExportPanel);
    });
    els.demoBtn.addEventListener('click', showDemo);
    els.clearBtn.addEventListener('click', clearAllData);
    els.resultsHomeBtn.addEventListener('click', showHome);

    document.querySelectorAll('[data-export]').forEach(function (button) {
      button.addEventListener('click', function () {
        Storage.download(button.dataset.export);
      });
    });

    // 只在实验界面禁用右键（避免任务中误触）；同意页和结果页保留浏览器默认行为。
    document.addEventListener('contextmenu', function (event) {
      if (els.taskScreen && !els.taskScreen.classList.contains('hidden')) {
        event.preventDefault();
      }
    });
    document.addEventListener('pointerdown', onFirstPointer, true);
    document.addEventListener('mcp:storage-error', showStorageWarning);

    window.addEventListener('beforeunload', function (event) {
      if (typeof Tasks !== 'undefined' && Tasks.isActive()) {
        event.preventDefault();
        event.returnValue = '';
      }
    });
  }

  function init() {
    els.consentScreen = $('consentScreen');
    els.homeScreen = $('homeScreen');
    els.taskScreen = $('taskScreen');
    els.resultsScreen = $('resultsScreen');
    els.consentCheck = $('consentCheck');
    els.subjectId = $('subjectId');
    els.kss = $('kss');
    els.sleepHours = $('sleepHours');
    els.caffeineMg = $('caffeineMg');
    els.deviceInfo = $('deviceInfo');
    els.startBtn = $('startBtn');
    els.homeMeta = $('homeMeta');
    els.homeCounts = $('homeCounts');
    els.continueBtn = $('continueBtn');
    els.viewResultsBtn = $('viewResultsBtn');
    els.newSessionBtn = $('newSessionBtn');
    els.homeExportBtn = $('homeExportBtn');
    els.homeExportPanel = $('homeExportPanel');
    els.demoBtn = $('demoBtn');
    els.clearBtn = $('clearBtn');
    els.resultsMeta = $('resultsMeta');
    els.resultCards = $('resultCards');
    els.pointingResults = $('pointingResults');
    els.fittsResults = $('fittsResults');
    els.trackingResults = $('trackingResults');
    els.stroopResults = $('stroopResults');
    els.nbackResults = $('nbackResults');
    els.resultsSource = $('resultsSource');
    els.resultsHomeBtn = $('resultsHomeBtn');
    els.resultsExportBtn = $('resultsExportBtn');
    els.resultsExportPanel = $('resultsExportPanel');
    els.demoBanner = $('demoBanner');
    els.storageBanner = $('storageBanner');

    if (!Storage.isAvailable()) showStorageWarning();

    device = Stats.deviceInfo();
    bind();
    Tasks.init();
    loadProfile();
    renderDevice();
    updateStartEnabled();

    Stats.measureRefreshHz(500).then(function (hz) {
      device.refresh_hz = hz;
      renderDevice();
    }).catch(function () {});

    if (Storage.hasSession() && Storage.getConsent()) {
      showHome();
    } else {
      showConsent();
    }
  }

  // 共享 UI 工具：main.js 最后加载，任务引擎（tasks.js）在运行时调用。
  global.UI = {
    requestFullscreen: requestFullscreen,
    exitFullscreen: exitFullscreen
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // PWA：注册离线缓存（cache-first，仅同源资产）。注册结果写入 body 标记，
  // 便于自检脚本与无头验证确认；失败只降级为在线模式，不影响实验流程。
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(function () {
      document.body.dataset.sw = 'ready';
    }).catch(function () {
      document.body.dataset.sw = 'unavailable';
    });
  } else {
    document.body.dataset.sw = 'unsupported';
  }
})(window);
