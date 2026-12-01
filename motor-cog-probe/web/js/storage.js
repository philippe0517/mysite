/* motor-cog-probe — local-only persistence and CSV export.
 * No network calls. All data stays in this browser profile.
 */
(function (global) {
  'use strict';

  var KEYS = {
    session: 'mcp_session_v1',
    trials: 'mcp_trials_v1',
    clicks: 'mcp_clicks_v1',
    trajectories: 'mcp_trajectories_v1',
    consent: 'mcp_consent_v1',
    profile: 'mcp_profile_v1'
  };

  var HEADERS = {
    session_meta: [
      'subject_id', 'session_id', 'started_at', 'screen_w', 'screen_h', 'dpr',
      'refresh_hz', 'input_device', 'browser', 'kss', 'sleep_hours',
      'caffeine_mg', 'data_version', 'data_source'
    ],
    trials: [
      'subject_id', 'session_id', 'task', 'trial_index', 'stimulus_type',
      'is_practice', 'delay_ms', 'rt_ms', 'correct', 'premature', 'miss',
      'data_source', 'timestamp'
    ],
    clicks: [
      'subject_id', 'session_id', 'task', 'trial_index', 'condition',
      'target_x', 'target_y', 'target_r', 'click_x', 'click_y',
      'offset_x', 'offset_y', 'hit', 'rt_ms', 'movement_time_ms',
      'path_length_px', 'data_source'
    ],
    trajectories: [
      'subject_id', 'session_id', 'task', 'trial_index', 'sample_index',
      't_ms', 'x', 'y', 'data_source'
    ]
  };

  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (error) {
      console.error('[Storage] 读取失败', key, error);
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.error('[Storage] 写入失败', key, error);
      try {
        document.dispatchEvent(new CustomEvent('mcp:storage-error', {
          detail: { key: key, message: String(error && error.message ? error.message : error) }
        }));
      } catch (dispatchError) {
        /* 事件派发失败时保持静默，避免影响实验流程 */
      }
      return false;
    }
  }

  function isAvailable() {
    try {
      var probe = 'mcp_probe_v1';
      localStorage.setItem(probe, '1');
      localStorage.removeItem(probe);
      return true;
    } catch (error) {
      return false;
    }
  }

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  function newSessionId(date) {
    var d = date || new Date();
    var stamp = String(d.getFullYear()) + pad(d.getMonth() + 1) + pad(d.getDate()) +
      '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
    var random = Math.floor(Math.random() * 0x10000).toString(16).toUpperCase();
    return 'S-' + stamp + '-' + random.padStart(4, '0');
  }

  function newSubjectId() {
    var random = Math.floor(Math.random() * 0x10000).toString(16).toUpperCase();
    return 'SUB-' + random.padStart(4, '0');
  }

  function getSession() {
    return readJSON(KEYS.session, null);
  }

  function hasSession() {
    var session = getSession();
    return !!(session && session.session_id && session.meta);
  }

  function getMeta() {
    var session = getSession();
    return (session && session.meta) ? session.meta : null;
  }

  function startSession(meta) {
    var session = {
      session_id: meta.session_id,
      subject_id: meta.subject_id,
      started_at: meta.started_at,
      meta: meta
    };
    writeJSON(KEYS.session, session);
    writeJSON(KEYS.trials, []);
    writeJSON(KEYS.clicks, []);
    writeJSON(KEYS.trajectories, []);
    setConsent(true);
    return session;
  }

  function updateMeta(patch) {
    var session = getSession();
    if (!session) return false;
    session.meta = Object.assign({}, session.meta || {}, patch);
    if (Object.prototype.hasOwnProperty.call(patch, 'subject_id')) {
      session.subject_id = patch.subject_id;
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'session_id')) {
      session.session_id = patch.session_id;
    }
    return writeJSON(KEYS.session, session);
  }

  function getTrials() {
    var rows = readJSON(KEYS.trials, []);
    return Array.isArray(rows) ? rows : [];
  }

  function appendRows(key, incoming) {
    if (!incoming || !incoming.length) return true;
    var rows = readJSON(key, []);
    if (!Array.isArray(rows)) rows = [];
    for (var i = 0; i < incoming.length; i += 1) {
      rows.push(incoming[i]);
    }
    return writeJSON(key, rows);
  }

  function addTrial(row) {
    return appendRows(KEYS.trials, [row]);
  }

  function addTrials(rows) {
    return appendRows(KEYS.trials, rows);
  }

  function getClicks() {
    var rows = readJSON(KEYS.clicks, []);
    return Array.isArray(rows) ? rows : [];
  }

  function addClick(row) {
    return appendRows(KEYS.clicks, [row]);
  }

  function getTrajectories() {
    var rows = readJSON(KEYS.trajectories, []);
    return Array.isArray(rows) ? rows : [];
  }

  function addTrajectory(row) {
    return appendRows(KEYS.trajectories, [row]);
  }

  function addTrajectories(rows) {
    return appendRows(KEYS.trajectories, rows);
  }

  function getTable(name) {
    if (name === 'session_meta') {
      var meta = getMeta();
      return meta ? [meta] : [];
    }
    if (name === 'trials') return getTrials();
    if (name === 'clicks') return getClicks();
    if (name === 'trajectories') return getTrajectories();
    return [];
  }

  function csvCell(value) {
    if (value === null || value === undefined) return '';
    var text = String(value);
    // 防 CSV 公式注入（仅对字符串字段生效，数值字段保持原样，避免破坏分析脚本）。
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) {
      text = "'" + text;
    }
    if (/[",\r\n]/.test(text)) {
      return '"' + text.replace(/"/g, '""') + '"';
    }
    return text;
  }

  function toCSV(name) {
    var columns = HEADERS[name];
    if (!columns) throw new Error('未知数据表: ' + name);
    var rows = getTable(name);
    var lines = [columns.join(',')];
    rows.forEach(function (row) {
      lines.push(columns.map(function (column) {
        return csvCell(row[column]);
      }).join(','));
    });
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  function download(name) {
    if (!HEADERS[name]) return false;
    var csv = toCSV(name);
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name + '.csv';
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        URL.revokeObjectURL(url);
      });
    });
    return true;
  }

  function counts() {
    var trials = getTrials();
    function ofTask(task) {
      return trials.filter(function (trial) { return trial.task === task; });
    }
    function formal(rows) {
      return rows.filter(function (trial) { return Number(trial.is_practice) === 0; }).length;
    }
    function practice(rows) {
      return rows.filter(function (trial) { return Number(trial.is_practice) === 1; }).length;
    }
    var calibration = ofTask('calibration');
    var srt = ofTask('srt');
    var gonogo = ofTask('gonogo');
    var pointing = ofTask('pointing');
    var fitts = ofTask('fitts');
    var tracking = ofTask('tracking');
    var stroop = ofTask('stroop');
    var nback = ofTask('nback');
    return {
      calibration: calibration.length,
      srtPractice: practice(srt),
      srtFormal: formal(srt),
      gngPractice: practice(gonogo),
      gngFormal: formal(gonogo),
      pointingPractice: practice(pointing),
      pointingFormal: formal(pointing),
      fittsPractice: practice(fitts),
      fittsFormal: formal(fitts),
      trackingFormal: formal(tracking),
      stroopPractice: practice(stroop),
      stroopFormal: formal(stroop),
      nbackPractice: practice(nback),
      nbackFormal: formal(nback),
      total: trials.length
    };
  }

  function isComplete() {
    var c = counts();
    return c.srtFormal >= 30 && c.gngFormal >= 40 && c.pointingFormal >= 25 &&
      c.fittsFormal >= 40 && c.trackingFormal >= 1;
  }

  function getConsent() {
    return localStorage.getItem(KEYS.consent) === '1';
  }

  function setConsent(value) {
    try {
      localStorage.setItem(KEYS.consent, value ? '1' : '0');
    } catch (error) {
      console.error('[Storage] 共识状态写入失败', error);
    }
  }

  function getProfile() {
    return readJSON(KEYS.profile, null);
  }

  function saveProfile(profile) {
    return writeJSON(KEYS.profile, profile);
  }

  function clearAll() {
    var doomed = {};
    Object.keys(KEYS).forEach(function (name) {
      doomed[KEYS[name]] = true;
    });
    try {
      for (var i = 0; i < localStorage.length; i += 1) {
        var key = localStorage.key(i);
        if (key && key.indexOf('mcp_') === 0) doomed[key] = true;
      }
    } catch (error) {
      console.error('[Storage] 枚举键名失败', error);
    }
    Object.keys(doomed).forEach(function (key) {
      try {
        localStorage.removeItem(key);
      } catch (error) {
        console.error('[Storage] 清除失败', key, error);
      }
    });
  }

  global.Storage = {
    KEYS: KEYS,
    HEADERS: HEADERS,
    newSessionId: newSessionId,
    newSubjectId: newSubjectId,
    getSession: getSession,
    hasSession: hasSession,
    getMeta: getMeta,
    startSession: startSession,
    updateMeta: updateMeta,
    getTrials: getTrials,
    addTrial: addTrial,
    addTrials: addTrials,
    getClicks: getClicks,
    addClick: addClick,
    getTrajectories: getTrajectories,
    addTrajectory: addTrajectory,
    addTrajectories: addTrajectories,
    isAvailable: isAvailable,
    getTable: getTable,
    toCSV: toCSV,
    download: download,
    counts: counts,
    isComplete: isComplete,
    getConsent: getConsent,
    setConsent: setConsent,
    getProfile: getProfile,
    saveProfile: saveProfile,
    clearAll: clearAll
  };
})(window);
