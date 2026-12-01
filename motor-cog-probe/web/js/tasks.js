/* motor-cog-probe — complete task engine (Phase 0–3).
 * Calibration, SRT, Go/No-Go, pointing, Fitts, and 30 s Lissajous tracking.
 * Timing/input use requestAnimationFrame + performance.now + pointer events only.
 * No setTimeout, setInterval, network access, or third-party code.
 */
(function (global) {
  'use strict';

  var FIXATION_MS = 600;
  var FEEDBACK_MS = 450;
  var RESPONSE_LIMIT_MS = 1500;
  var CALIBRATION_N = 5;
  var CALIBRATION_WAIT_MS = 350;
  var SRT_PRACTICE = 5;
  var SRT_FORMAL = 30;
  var GNG_PRACTICE = 5;
  var GNG_FORMAL = 40;
  var POINTING_PRACTICE = 5;
  var POINTING_FORMAL = 25;
  var POINTING_TARGET_R = 30;
  var POINTING_MARGIN = 80;
  var FITTS_PRACTICE = 5;
  var FITTS_FORMAL = 40;
  var FITTS_START_R = 35;
  var TRACKING_DURATION_MS = 30000;
  var TRACKING_PERIOD_MS = 6000;
  var TRACKING_TARGET_R = 40;
  var TRAJECTORY_MIN_MS = 8;
  var STROOP_PRACTICE = 4;
  var STROOP_FORMAL = 30;
  var STROOP_STIM_MS = 2500;
  var NBACK_PRACTICE = 4;
  var NBACK_FORMAL = 24;
  var NBACK_STIM_MS = 2000;
  var NBACK_N = 2;
  // Stroop 刺激用固定调色板：语义词（红/绿/蓝）与墨色（ink）独立随机组合。
  var STROOP_WORDS = ['红', '绿', '蓝'];
  var STROOP_INKS = ['red', 'green', 'blue'];
  var STROOP_INK_HEX = { red: '#e4574f', green: '#35e0a6', blue: '#5aa2e8' };
  // N-back 字母池：避免外形易混淆的字母，降低读误对工作记忆测量的污染。
  var NBACK_LETTERS = ['B', 'F', 'H', 'K', 'M', 'Q', 'R', 'T'];

  var T = {};
  var initialized = false;
  var active = false;
  var rafId = 0;
  var state = 'idle';
  var currentTask = null;
  var sequence = [];
  var cursor = 0;
  var trial = null;
  var trialData = null;
  var stateAt = 0;
  var delayStart = 0;
  var stimulusAt = 0;
  var stimulusOnset = 0;
  var deadline = 0;
  var feedbackUntil = 0;
  var waitUntil = 0;
  var blockPending = false;
  var doneCallback = null;
  var path = [];
  var targetAt = 0;
  var targetGeom = null;
  var calIndex = 0;
  var fittsStartCenter = null;
  var fittsTargetGeom = null;
  var fittsStartAt = 0;
  var trackingStartedAt = 0;
  var trackingLastTargetSample = -1;
  var trackingLastCursorSample = -1;
  var trackingTargetRows = [];
  var trackingCursorRows = [];
  var trackingTrialData = null;

  function $(id) {
    return document.getElementById(id);
  }

  function cancelLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function hideStimuli() {
    T.dot.classList.add('hidden');
    T.fixation.classList.add('hidden');
    T.target.classList.add('hidden');
    T.pointTarget.classList.add('hidden');
    T.fittsStart.classList.add('hidden');
    T.fittsTarget.classList.add('hidden');
    T.trackingTarget.classList.add('hidden');
    T.aimCursor.classList.add('hidden');
    T.stroopWord.classList.add('hidden');
    T.stroopButtons.classList.add('hidden');
    T.nbackLetter.classList.add('hidden');
    T.nbackButtons.classList.add('hidden');
    T.feedback.classList.add('hidden');
  }

  function showAim(event, stageRect) {
    T.aimCursor.classList.remove('hidden');
    T.aimCursor.style.left = (event.clientX - stageRect.left) + 'px';
    T.aimCursor.style.top = (event.clientY - stageRect.top) + 'px';
  }

  function updateProgress() {
    var c = Storage.counts();
    if (currentTask === 'srt') {
      T.progress.textContent = '练习 ' + Math.min(c.srtPractice, SRT_PRACTICE) + '/' + SRT_PRACTICE +
        ' · 正式 ' + Math.min(c.srtFormal, SRT_FORMAL) + '/' + SRT_FORMAL;
    } else if (currentTask === 'gonogo') {
      T.progress.textContent = '练习 ' + Math.min(c.gngPractice, GNG_PRACTICE) + '/' + GNG_PRACTICE +
        ' · 正式 ' + Math.min(c.gngFormal, GNG_FORMAL) + '/' + GNG_FORMAL;
    } else if (currentTask === 'pointing') {
      T.progress.textContent = '练习 ' + Math.min(c.pointingPractice, POINTING_PRACTICE) + '/' + POINTING_PRACTICE +
        ' · 正式 ' + Math.min(c.pointingFormal, POINTING_FORMAL) + '/' + POINTING_FORMAL;
    } else if (currentTask === 'fitts') {
      T.progress.textContent = '练习 ' + Math.min(c.fittsPractice, FITTS_PRACTICE) + '/' + FITTS_PRACTICE +
        ' · 正式 ' + Math.min(c.fittsFormal, FITTS_FORMAL) + '/' + FITTS_FORMAL;
    } else if (currentTask === 'tracking') {
      T.progress.textContent = '追踪 ' + Math.min(c.trackingFormal, 1) + '/1';
    } else if (currentTask === 'stroop') {
      T.progress.textContent = '练习 ' + Math.min(c.stroopPractice, STROOP_PRACTICE) + '/' + STROOP_PRACTICE +
        ' · 正式 ' + Math.min(c.stroopFormal, STROOP_FORMAL) + '/' + STROOP_FORMAL;
    } else if (currentTask === 'nback') {
      T.progress.textContent = '练习 ' + Math.min(c.nbackPractice, NBACK_PRACTICE) + '/' + NBACK_PRACTICE +
        ' · 正式 ' + Math.min(c.nbackFormal, NBACK_FORMAL) + '/' + NBACK_FORMAL;
    }
  }

  function showPrep(kind) {
    active = false;
    cancelLoop();
    state = 'prep';
    currentTask = kind;
    T.aimCursor.classList.add('hidden');
    var c = Storage.counts();

    T.prep.classList.remove('hidden');
    T.stage.classList.add('hidden');
    T.block.classList.add('hidden');
    T.status.textContent = '';
    T.stage.dataset.state = 'prep';
    T.stage.dataset.task = kind;
    T.stage.dataset.trial = '';
    T.stage.dataset.stimulus = '';
    T.stage.dataset.practice = '';
    T.startBtn.disabled = false;

    if (kind === 'calibration') {
      T.title.textContent = '设备校准';
      T.progress.textContent = '校准 ' + Math.min(c.calibration, CALIBRATION_N) + '/' + CALIBRATION_N;
      T.prepTitle.textContent = '设备校准';
      T.prepText.textContent = '请点击屏幕中央的圆点 5 次，用于记录当前设备与指针延迟。任务中隐藏系统光标，并显示程序化十字准星。';
      T.startBtn.textContent = c.calibration > 0 ? '继续校准' : '开始校准';
      return;
    }

    if (kind === 'srt') {
      T.title.textContent = '任务一 · 简单反应时（SRT）';
      T.progress.textContent = '练习 ' + c.srtPractice + '/' + SRT_PRACTICE + ' · 正式 ' + c.srtFormal + '/' + SRT_FORMAL;
      T.prepTitle.textContent = '简单反应时（SRT）';
      T.prepText.textContent = '注视点消失后，屏幕中央会出现绿色圆点。看到圆点后尽快按空格键。圆点出现前有 0.8–2.0 秒随机等待，提前按会被记为抢按。共 5 次练习 + 30 次正式试次。';
      T.startBtn.textContent = (c.srtPractice > 0 || c.srtFormal > 0) ? '继续任务' : '开始练习';
      return;
    }

    if (kind === 'gonogo') {
      T.title.textContent = '任务二 · Go / No-Go';
      T.progress.textContent = '练习 ' + c.gngPractice + '/' + GNG_PRACTICE + ' · 正式 ' + c.gngFormal + '/' + GNG_FORMAL;
      T.prepTitle.textContent = 'Go / No-Go';
      T.prepText.textContent = '看到绿色圆点按空格键；看到红色圆点不要按。每次最多 1.5 秒。正式试次中绿色约 70%、红色约 30%。共 5 次练习 + 40 次正式试次。';
      T.startBtn.textContent = (c.gngPractice > 0 || c.gngFormal > 0) ? '继续任务' : '开始练习';
      return;
    }

    if (kind === 'pointing') {
      T.title.textContent = '任务三 · 指向精度（Pointing）';
      T.progress.textContent = '练习 ' + c.pointingPractice + '/' + POINTING_PRACTICE + ' · 正式 ' + c.pointingFormal + '/' + POINTING_FORMAL;
      T.prepTitle.textContent = '指向精度（Pointing）';
      T.prepText.textContent = '屏幕会随机出现一个直径 60px 的实心圆目标。看到目标后尽快点击它的中心；点击后立即出现下一个目标。点偏也会记录并立即进入下一试次，不重试。共 5 次练习 + 25 次正式试次。';
      T.startBtn.textContent = (c.pointingPractice > 0 || c.pointingFormal > 0) ? '继续任务' : '开始练习';
      return;
    }

    if (kind === 'fitts') {
      T.title.textContent = '任务四 · Fitts 指向时间';
      T.progress.textContent = '练习 ' + c.fittsPractice + '/' + FITTS_PRACTICE + ' · 正式 ' + c.fittsFormal + '/' + FITTS_FORMAL;
      T.prepTitle.textContent = 'Fitts 指向时间';
      T.prepText.textContent = '底部中央是固定起点。点击起点后，目标会随机出现在左或右一侧；尽快点击目标中心。正式阶段有 2 个距离（300/600 px）× 2 个宽度（40/80 px），每个条件 10 次；共 5 次练习 + 40 次正式。试次间会重新显示起点。';
      T.startBtn.textContent = (c.fittsPractice > 0 || c.fittsFormal > 0) ? '继续任务' : '开始练习';
      return;
    }

    T.title.textContent = '任务五 · 持续追踪';
    T.progress.textContent = '追踪 ' + Math.min(c.trackingFormal, 1) + '/1';
    T.prepTitle.textContent = '持续追踪';
    T.prepText.textContent = '屏幕上的圆形目标会沿 Lissajous 路径移动 30 秒，周期 6 秒，目标半径 40px。请用鼠标或手指拖动指针，尽可能贴近目标中心。该任务只做一次，没有练习。';
    T.startBtn.textContent = c.trackingFormal > 0 ? '已完成' : '开始追踪';

  if (kind === 'stroop') {    T.title.textContent = '任务六 · Stroop 色词干扰';
    T.progress.textContent = '练习 ' + c.stroopPractice + '/' + STROOP_PRACTICE + ' · 正式 ' + c.stroopFormal + '/' + STROOP_FORMAL;
    T.prepTitle.textContent = 'Stroop 色词干扰';
    T.prepText.textContent = '屏幕中央会出现一个颜色字（词义与颜色可能不一致，例如红色的“绿”字）。请尽快选择它的墨水颜色：点击下方红/绿/蓝按钮，或按键盘 1/2/3（R/G/B）。每次最多 2.5 秒。共 4 次练习 + 30 次正式试次。';
    T.startBtn.textContent = (c.stroopPractice > 0 || c.stroopFormal > 0) ? '继续任务' : '开始练习';
    return;
  }

  if (kind === 'nback') {
    T.title.textContent = '任务七 · 2-back 工作记忆';
    T.progress.textContent = '练习 ' + c.nbackPractice + '/' + NBACK_PRACTICE + ' · 正式 ' + c.nbackFormal + '/' + NBACK_FORMAL;
    T.prepTitle.textContent = '2-back 工作记忆';
    T.prepText.textContent = '屏幕会逐个出现字母。判断当前字母是否与往前第 2 个字母相同：相同点击“匹配”（键盘 M），不同点击“不匹配”（键盘 N）。每次最多 2 秒。共 4 次练习 + 24 次正式试次。';
    T.startBtn.textContent = (c.nbackPractice > 0 || c.nbackFormal > 0) ? '继续任务' : '开始练习';
    return;
  }
  }

  function hashString(text) {    var hash = 2166136261;
    for (var i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function mulberry32(seed) {
    var value = seed >>> 0;
    return function () {
      value = (value + 0x6D2B79F5) | 0;
      var t = Math.imul(value ^ (value >>> 15), 1 | value);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(items, random) {
    for (var i = items.length - 1; i > 0; i -= 1) {
      var j = Math.floor(random() * (i + 1));
      var tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }
    return items;
  }

  function fittsConditions() {
    return [
      { name: 'A300_W40', A: 300, W: 40 },
      { name: 'A300_W80', A: 300, W: 80 },
      { name: 'A600_W40', A: 600, W: 40 },
      { name: 'A600_W80', A: 600, W: 80 }
    ];
  }

  function buildSequence(task, sessionId) {
    var i;
    if (task === 'srt') {
      var srt = [];
      for (i = 1; i <= SRT_PRACTICE + SRT_FORMAL; i += 1) {
        srt.push({ trial_index: i, is_practice: i <= SRT_PRACTICE ? 1 : 0, stimulus_type: 'go' });
      }
      return srt;
    }

    if (task === 'pointing') {
      var pointing = [];
      for (i = 1; i <= POINTING_PRACTICE + POINTING_FORMAL; i += 1) {
        pointing.push({ trial_index: i, is_practice: i <= POINTING_PRACTICE ? 1 : 0, stimulus_type: 'target' });
      }
      return pointing;
    }

    if (task === 'fitts') {
      var defs = fittsConditions();
      var random = mulberry32(hashString(sessionId + '|fitts|v1'));
      var practice = [defs[0], defs[1], defs[2], defs[3], defs[0]];
      var formal = [];
      defs.forEach(function (condition) {
        for (var k = 0; k < 10; k += 1) formal.push(condition);
      });
      shuffle(formal, random);
      var fitts = [];
      practice.forEach(function (condition, index) {
        fitts.push({
          trial_index: index + 1,
          is_practice: 1,
          stimulus_type: 'target',
          condition: condition.name,
          A: condition.A,
          W: condition.W
        });
      });
      formal.forEach(function (condition, index) {
        fitts.push({
          trial_index: FITTS_PRACTICE + index + 1,
          is_practice: 0,
          stimulus_type: 'target',
          condition: condition.name,
          A: condition.A,
          W: condition.W
        });
      });
      return fitts;
    }

    if (task === 'tracking') {
      return [{ trial_index: 1, is_practice: 0, stimulus_type: 'tracking' }];
    }

    // Stroop：语义词与墨色独立抽取；约半数一致、半数不一致。
    // stimulus_type 编码完整刺激信息：'congruent-红-red'（词义-墨色），分析端据此复原条件。
    if (task === 'stroop') {
      var randomStroop = mulberry32(hashString(sessionId + '|stroop|v1'));
      var stroop = [];
      for (var s = 1; s <= STROOP_PRACTICE + STROOP_FORMAL; s += 1) {
        var incongruent = randomStroop() < 0.5;
        var wordIndex = Math.floor(randomStroop() * STROOP_WORDS.length);
        var inkIndex;
        if (incongruent) {
          inkIndex = (wordIndex + 1 + Math.floor(randomStroop() * (STROOP_WORDS.length - 1))) % STROOP_WORDS.length;
        } else {
          inkIndex = wordIndex;
        }
        var congruent = wordIndex === inkIndex;
        stroop.push({
          trial_index: s,
          is_practice: s <= STROOP_PRACTICE ? 1 : 0,
          stimulus_type: (congruent ? 'congruent' : 'incongruent') + '-' + STROOP_WORDS[wordIndex] + '-' + STROOP_INKS[inkIndex]
        });
      }
      return stroop;
    }

    // 2-back：第 i 个字母与第 i-2 个相同即 match。前 NBACK_N 个必然为 mismatch。
    // match 概率约 0.3；生成不匹配字母时排除 2 步前的字母。
    if (task === 'nback') {
      var randomNback = mulberry32(hashString(sessionId + '|nback|v1'));
      var letters = [];
      var nback = [];
      for (var n = 0; n < NBACK_PRACTICE + NBACK_FORMAL; n += 1) {
        var isMatch = n >= NBACK_N && randomNback() < 0.3;
        var letter;
        if (isMatch) {
          letter = letters[n - NBACK_N];
        } else {
          do {
            letter = NBACK_LETTERS[Math.floor(randomNback() * NBACK_LETTERS.length)];
          } while (n >= NBACK_N && letter === letters[n - NBACK_N]);
        }
        letters.push(letter);
        nback.push({
          trial_index: n + 1,
          is_practice: n < NBACK_PRACTICE ? 1 : 0,
          stimulus_type: isMatch ? 'match' : 'mismatch',
          letter: letter
        });
      }
      return nback;
    }

    var randomGng = mulberry32(hashString(sessionId + '|gonogo|v1'));
    var practiceTypes = shuffle(['go', 'go', 'go', 'nogo', 'nogo'], randomGng);
    var formalTypes = [];
    var go;
    for (go = 0; go < 28; go += 1) formalTypes.push('go');
    var noGo;
    for (noGo = 0; noGo < 12; noGo += 1) formalTypes.push('nogo');
    shuffle(formalTypes, randomGng);

    var gng = [];
    practiceTypes.forEach(function (type, index) {
      gng.push({ trial_index: index + 1, is_practice: 1, stimulus_type: type });
    });
    formalTypes.forEach(function (type, index) {
      gng.push({ trial_index: GNG_PRACTICE + index + 1, is_practice: 0, stimulus_type: type });
    });
    return gng;
  }

  function showBlock() {
    state = 'block';
    T.stage.classList.add('hidden');
    T.block.classList.remove('hidden');
    T.blockTitle.textContent = '练习结束';
    if (currentTask === 'srt') {
      T.blockText.textContent = '接下来是 30 次正式试次。看到绿色圆点后尽快按空格键。';
    } else if (currentTask === 'gonogo') {
      T.blockText.textContent = '接下来是 40 次正式试次：绿色圆点按空格键，红色圆点不要按。';
    } else if (currentTask === 'pointing') {
      T.blockText.textContent = '接下来是 25 次正式试次。点击随机出现的圆点；点偏也会记录并立即进入下一试次。';
    } else if (currentTask === 'stroop') {
      T.blockText.textContent = '接下来是 30 次正式试次。尽快选择屏幕中央颜色字的墨水颜色：点击红/绿/蓝按钮，或按 1/2/3（R/G/B）。';
    } else if (currentTask === 'nback') {
      T.blockText.textContent = '接下来是 24 次正式试次。判断当前字母与往前第 2 个是否相同：点击“匹配”（M）或“不匹配”（N）。';
    } else {
      T.blockText.textContent = '接下来是 40 次正式 Fitts 试次：先点底部起点，再尽快点击出现的目标中心。';
    }
    T.status.textContent = '练习结束';
  }

  function beginTrial() {
    if (!active) return;
    if (cursor >= sequence.length) {
      completeTask();
      return;
    }
    var item = sequence[cursor];
    if (Number(item.is_practice) === 0 && blockPending) {
      showBlock();
      return;
    }
    var session = Storage.getSession();
    if (!session) {
      active = false;
      cancelLoop();
      return;
    }

    trial = item;
    trialData = {
      subject_id: session.subject_id,
      session_id: session.session_id,
      task: currentTask,
      trial_index: item.trial_index,
      stimulus_type: item.stimulus_type,
      is_practice: item.is_practice,
      delay_ms: '',
      rt_ms: '',
      correct: '',
      premature: 0,
      miss: 0,
      data_source: 'real',
      timestamp: ''
    };
    path = [];
    state = 'fixation';
    stateAt = performance.now();

    T.prep.classList.add('hidden');
    T.block.classList.add('hidden');
    T.stage.classList.remove('hidden');
    hideStimuli();
    T.fixation.classList.remove('hidden');
    T.stage.dataset.state = 'fixation';
    T.stage.dataset.task = currentTask;
    T.stage.dataset.trial = String(item.trial_index);
    T.stage.dataset.stimulus = item.stimulus_type;
    T.stage.dataset.practice = String(item.is_practice);
    T.status.textContent = '注视点';
    updateProgress();
  }

  function beginPointingTrial() {
    if (!active) return;
    if (cursor >= sequence.length) {
      completeTask();
      return;
    }
    var item = sequence[cursor];
    if (Number(item.is_practice) === 0 && blockPending) {
      showBlock();
      return;
    }
    var session = Storage.getSession();
    if (!session) {
      active = false;
      return;
    }

    trial = item;
    trialData = {
      subject_id: session.subject_id,
      session_id: session.session_id,
      task: 'pointing',
      trial_index: item.trial_index,
      stimulus_type: 'target',
      is_practice: item.is_practice,
      delay_ms: 0,
      rt_ms: '',
      correct: '',
      premature: 0,
      miss: 0,
      data_source: 'real',
      timestamp: ''
    };
    path = [];
    state = 'pointing-aim';

    T.prep.classList.add('hidden');
    T.block.classList.add('hidden');
    T.stage.classList.remove('hidden');
    hideStimuli();

    var stageRect = T.stage.getBoundingClientRect();
    targetGeom = Pointing.randomTarget(stageRect, POINTING_TARGET_R, POINTING_MARGIN);
    T.pointTarget.style.left = targetGeom.left + 'px';
    T.pointTarget.style.top = targetGeom.top + 'px';
    T.pointTarget.classList.remove('hidden');
    T.aimCursor.classList.remove('hidden');
    targetAt = performance.now();

    T.stage.dataset.state = 'pointing-aim';
    T.stage.dataset.task = 'pointing';
    T.stage.dataset.trial = String(item.trial_index);
    T.stage.dataset.stimulus = 'target';
    T.stage.dataset.practice = String(item.is_practice);
    T.status.textContent = '点击目标';
    updateProgress();
  }

  function beginFittsTrial() {
    if (!active) return;
    if (cursor >= sequence.length) {
      completeTask();
      return;
    }
    var item = sequence[cursor];
    if (Number(item.is_practice) === 0 && blockPending) {
      showBlock();
      return;
    }
    var session = Storage.getSession();
    if (!session) {
      active = false;
      return;
    }

    trial = item;
    trialData = {
      subject_id: session.subject_id,
      session_id: session.session_id,
      task: 'fitts',
      trial_index: item.trial_index,
      stimulus_type: 'target',
      is_practice: item.is_practice,
      delay_ms: 0,
      rt_ms: '',
      correct: '',
      premature: 0,
      miss: 0,
      data_source: 'real',
      timestamp: ''
    };
    path = [];
    state = 'fitts-start';

    T.prep.classList.add('hidden');
    T.block.classList.add('hidden');
    T.stage.classList.remove('hidden');
    hideStimuli();

    var stageRect = T.stage.getBoundingClientRect();
    // 预先用最大条件（A=600, W=80）检查可用区域，避免目标被裁到屏幕外。
    if (!fittsCandidates(stageRect, 600, 40).length) {
      abortFittsLayout();
      return;
    }
    fittsStartCenter = {
      x: stageRect.left + stageRect.width / 2,
      y: stageRect.top + stageRect.height - 90
    };
    T.fittsStart.style.left = (fittsStartCenter.x - stageRect.left - FITTS_START_R) + 'px';
    T.fittsStart.style.top = (fittsStartCenter.y - stageRect.top - FITTS_START_R) + 'px';
    T.fittsStart.classList.remove('hidden');
    T.aimCursor.classList.remove('hidden');

    T.stage.dataset.state = 'fitts-start';
    T.stage.dataset.task = 'fitts';
    T.stage.dataset.trial = String(item.trial_index);
    T.stage.dataset.stimulus = 'start';
    T.stage.dataset.practice = String(item.is_practice);
    T.status.textContent = '点击底部起点';
    updateProgress();
  }

  function beginTracking() {
    if (!active) return;
    if (cursor >= sequence.length) {
      completeTask();
      return;
    }
    trial = sequence[cursor];
    var session = Storage.getSession();
    if (!session) {
      active = false;
      return;
    }
    currentTask = 'tracking';
    state = 'tracking';
    trackingTargetRows = [];
    trackingCursorRows = [];
    trackingLastTargetSample = -1;
    trackingLastCursorSample = -1;
    trackingStartedAt = performance.now();
    trackingTrialData = {
      subject_id: session.subject_id,
      session_id: session.session_id,
      task: 'tracking',
      trial_index: 1,
      stimulus_type: 'tracking',
      is_practice: 0,
      delay_ms: 0,
      rt_ms: '',
      correct: 1,
      premature: 0,
      miss: 0,
      data_source: 'real',
      timestamp: ''
    };

    T.prep.classList.add('hidden');
    T.block.classList.add('hidden');
    T.stage.classList.remove('hidden');
    hideStimuli();
    T.trackingTarget.classList.remove('hidden');
    T.aimCursor.classList.remove('hidden');
    var initialTarget = trackingTargetAt(0);
    var initialRect = T.stage.getBoundingClientRect();
    T.trackingTarget.style.left = (initialTarget.x - initialRect.left - TRACKING_TARGET_R) + 'px';
    T.trackingTarget.style.top = (initialTarget.y - initialRect.top - TRACKING_TARGET_R) + 'px';
    T.stage.dataset.state = 'tracking';
    T.stage.dataset.task = 'tracking';
    T.stage.dataset.trial = '1';
    T.stage.dataset.stimulus = 'tracking';
    T.stage.dataset.practice = '0';
    T.status.textContent = '跟随目标';
    T.progress.textContent = '追踪 0.0 / 30 s';
    startLoop();
  }

  function trackingTargetAt(elapsed) {
    var stageRect = T.stage.getBoundingClientRect();
    var cx = stageRect.left + stageRect.width / 2;
    var cy = stageRect.top + stageRect.height / 2;
    var ax = stageRect.width * 0.28;
    var ay = stageRect.height * 0.24;
    var phase = 2 * Math.PI * elapsed / TRACKING_PERIOD_MS;
    return {
      x: cx + ax * Math.sin(phase),
      y: cy + ay * Math.sin(2 * phase + Math.PI / 3),
      left: 0,
      top: 0
    };
  }

  function updateTracking(now) {
    var elapsed = now - trackingStartedAt;
    if (elapsed >= TRACKING_DURATION_MS) {
      finishTracking();
      return;
    }
    var target = trackingTargetAt(elapsed);
    var stageRect = T.stage.getBoundingClientRect();
    T.trackingTarget.style.left = (target.x - stageRect.left - TRACKING_TARGET_R) + 'px';
    T.trackingTarget.style.top = (target.y - stageRect.top - TRACKING_TARGET_R) + 'px';

    if (elapsed - trackingLastTargetSample >= TRAJECTORY_MIN_MS) {
      trackingTargetRows.push({
        subject_id: trackingTrialData.subject_id,
        session_id: trackingTrialData.session_id,
        task: 'tracking_target',
        trial_index: 1,
        sample_index: trackingTargetRows.length,
        t_ms: Math.round(elapsed),
        x: Math.round(target.x * 10) / 10,
        y: Math.round(target.y * 10) / 10,
        data_source: 'real'
      });
      trackingLastTargetSample = elapsed;
    }
    T.progress.textContent = '追踪 ' + (elapsed / 1000).toFixed(1) + ' / 30 s';
  }

  function finishTracking() {
    if (state !== 'tracking') return;
    var session = Storage.getSession();
    active = false;
    state = 'done';
    cancelLoop();
    hideStimuli();
    T.stage.classList.add('hidden');
    if (session && trackingTrialData) {
      // 目标轨迹与指针轨迹一次性写入，避免 30 秒任务结束时数千次全表重写。
      Storage.addTrajectories(trackingTargetRows.concat(trackingCursorRows));
      trackingTrialData.timestamp = new Date().toISOString();
      Storage.addTrial(trackingTrialData);
    }
    T.status.textContent = '追踪完成';
    resume(doneCallback);
  }

  function enterDelay(now) {
    state = 'delay';
    stateAt = now;
    delayStart = now;
    T.fixation.classList.add('hidden');
    T.dot.classList.add('hidden');
    T.feedback.classList.add('hidden');
    T.target.classList.add('hidden');
    var delay = (currentTask === 'stroop' || currentTask === 'nback') ? 700 : 800 + Math.floor(Math.random() * 1201);
    stimulusAt = now + delay;
    T.stage.dataset.state = 'delay';
    T.status.textContent = '等待圆点';
  }

  function enterStimulus(now) {
    state = 'stimulus';
    stimulusOnset = now;
    deadline = now + (currentTask === 'stroop' ? STROOP_STIM_MS
      : currentTask === 'nback' ? NBACK_STIM_MS
      : RESPONSE_LIMIT_MS);
    T.fixation.classList.add('hidden');
    T.feedback.classList.add('hidden');
    T.target.classList.add('hidden');
    if (currentTask === 'stroop') {
      // stimulus_type 编码为 'congruent-红-red'（条件-词义-墨色），此处复原呈现。
      var parts = String(trial.stimulus_type).split('-');
      T.stroopWord.textContent = parts[1];
      T.stroopWord.style.color = STROOP_INK_HEX[parts[2]] || STROOP_INK_HEX.red;
      T.stroopWord.classList.remove('hidden');
      T.stroopButtons.classList.remove('hidden');
    } else if (currentTask === 'nback') {
      T.nbackLetter.textContent = trial.letter || '';
      T.nbackLetter.classList.remove('hidden');
      T.nbackButtons.classList.remove('hidden');
    } else {
      T.dot.classList.add('hidden');
      T.dot.classList.remove('hidden');
      T.dot.classList.toggle('nogo', currentTask === 'gonogo' && trial.stimulus_type === 'nogo');
    }
    T.stage.dataset.state = 'stimulus';
    trialData.delay_ms = Math.round(now - delayStart);
    T.status.textContent = '请反应';
  }

  function registerPremature() {
    if (!trialData) return;
    trialData.premature = 1;
    trialData.correct = 0;
    trialData.rt_ms = '';
    trialData.delay_ms = '';
    finalizeTrial('抢按 · 本次无效');
  }

  function registerResponse() {
    if (!trialData) return;
    var rt = Math.max(0, Math.round(performance.now() - stimulusOnset));
    trialData.rt_ms = rt;
    trialData.premature = 0;
    trialData.miss = 0;
    if (currentTask === 'srt') {
      trialData.correct = 1;
      finalizeTrial('正确 · ' + rt + ' ms');
      return;
    }
    if (trial.stimulus_type === 'go') {
      trialData.correct = 1;
      finalizeTrial('正确 · ' + rt + ' ms');
      return;
    }
    trialData.correct = 0;
    finalizeTrial('误按 · 本次无效');
  }

  function registerTimeout() {
    if (!trialData) return;
    if (currentTask === 'stroop' || currentTask === 'nback') {
      trialData.miss = 1;
      trialData.correct = 0;
      trialData.rt_ms = '';
      finalizeTrial('超时未响应 · 本次无效');
      return;
    }
    if (currentTask === 'srt' || trial.stimulus_type === 'go') {
      trialData.miss = 1;
      trialData.correct = 0;
      trialData.rt_ms = '';
      finalizeTrial('漏按 · 本次无效');
      return;
    }
    trialData.miss = 0;
    trialData.correct = 1;
    trialData.rt_ms = '';
    finalizeTrial('正确抑制');
  }

  // Stroop / N-back 的统一响应入口：按钮 pointerdown 与键盘快捷键都走这里。
  // 注视/等待期响应 = 抢按（premature）；刺激期内响应按是否匹配墨色/2-back 判定。
  function respondChoice(answer, event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    if (!active) return;
    if (state === 'fixation' || state === 'delay') {
      registerPremature();
      return;
    }
    if (state !== 'stimulus' || !trialData) return;
    var rt = Math.max(0, Math.round(performance.now() - stimulusOnset));
    trialData.rt_ms = rt;
    trialData.premature = 0;
    trialData.miss = 0;
    var expected;
    if (currentTask === 'stroop') {
      expected = String(trial.stimulus_type).split('-')[2];
    } else if (currentTask === 'nback') {
      expected = trial.stimulus_type;
    } else {
      return;
    }
    trialData.correct = answer === expected ? 1 : 0;
    finalizeTrial((answer === expected ? '正确' : '错误') + ' · ' + rt + ' ms');
  }

  function onChoiceButtonsDown(event) {
    if (!active || currentTask !== 'stroop' && currentTask !== 'nback') return;
    var target = event.target;
    var button = target && typeof target.closest === 'function' ? target.closest('button') : null;
    if (!button) return;
    var answer = button.getAttribute('data-color') || button.getAttribute('data-answer');
    if (answer) respondChoice(answer, event);
  }

  function finalizeTrial(text) {
    if (!trialData) return;
    state = 'feedback';
    feedbackUntil = performance.now() + FEEDBACK_MS;
    trialData.timestamp = new Date().toISOString();
    trialData.correct = Number(trialData.correct) === 1 ? 1 : 0;
    trialData.premature = Number(trialData.premature) === 1 ? 1 : 0;
    trialData.miss = Number(trialData.miss) === 1 ? 1 : 0;
    Storage.addTrial(trialData);

    T.dot.classList.add('hidden');
    T.fixation.classList.add('hidden');
    T.target.classList.add('hidden');
    T.stroopWord.classList.add('hidden');
    T.stroopButtons.classList.add('hidden');
    T.nbackLetter.classList.add('hidden');
    T.nbackButtons.classList.add('hidden');
    T.feedback.textContent = text;
    T.feedback.classList.remove('hidden');
    T.stage.dataset.state = 'feedback';
    T.status.textContent = text;
    updateProgress();
  }

  function afterFeedback() {
    T.feedback.classList.add('hidden');
    state = 'idle';
    cursor += 1;
    if (cursor >= sequence.length) {
      completeTask();
      return;
    }
    if (Number(sequence[cursor].is_practice) === 0 && blockPending) {
      showBlock();
      return;
    }
    beginTrial();
  }

  function startLoop() {
    if (rafId) return;
    function frame(now) {
      rafId = 0;
      if (!active) return;
      if (state === 'tracking') {
        updateTracking(now);
      } else if (state === 'fixation' && now - stateAt >= FIXATION_MS) {
        enterDelay(now);
      } else if (state === 'delay' && now >= stimulusAt) {
        enterStimulus(now);
      } else if (state === 'stimulus' && now >= deadline) {
        registerTimeout();
      } else if (state === 'feedback' && now >= feedbackUntil) {
        afterFeedback();
      } else if (state === 'calibration-wait' && now >= waitUntil) {
        nextCalibration();
      }
      if (active) rafId = requestAnimationFrame(frame);
    }
    rafId = requestAnimationFrame(frame);
  }

  function pathLength(clickX, clickY) {
    var length = 0;
    for (var i = 1; i < path.length; i += 1) {
      length += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    }
    if (path.length) {
      length += Math.hypot(clickX - path[path.length - 1].x, clickY - path[path.length - 1].y);
    }
    return Math.round(length * 100) / 100;
  }

  function recordTrajectory(task, trialIndex, points, onset) {
    var session = Storage.getSession();
    if (!session) return;
    var last = -Infinity;
    var rows = [];
    points.forEach(function (point) {
      var t = point.t - onset;
      if (!Number.isFinite(t) || t < 0) return;
      if (t - last < TRAJECTORY_MIN_MS) return;
      rows.push({
        subject_id: session.subject_id,
        session_id: session.session_id,
        task: task,
        trial_index: trialIndex,
        sample_index: rows.length,
        t_ms: Math.round(t),
        x: Math.round(point.x * 100) / 100,
        y: Math.round(point.y * 100) / 100,
        data_source: 'real'
      });
      last = t;
    });
    // 每个试次只写一次 localStorage，避免逐点重写整张表导致 O(n²) 卡顿。
    Storage.addTrajectories(rows);
  }

  function beginTask(task) {
    if (!Storage.hasSession()) return;
    if (task === 'tracking') {
      var existingTracking = Storage.getTrials().filter(function (row) { return row.task === 'tracking'; });
      if (existingTracking.length >= 1) {
        completeTask();
        return;
      }
      sequence = buildSequence('tracking', Storage.getSession().session_id);
      cursor = 0;
      currentTask = 'tracking';
      active = true;
      beginTracking();
      return;
    }

    var session = Storage.getSession();
    var existing = Storage.getTrials().filter(function (row) { return row.task === task; });
    var existingFormal = existing.filter(function (row) { return Number(row.is_practice) === 0; }).length;
    sequence = buildSequence(task, session.session_id);
    if (existing.length >= sequence.length) {
      completeTask();
      return;
    }
    cursor = existing.length;
    blockPending = existingFormal === 0;
    currentTask = task;

    T.prep.classList.add('hidden');
    T.block.classList.add('hidden');
    T.stage.classList.remove('hidden');
    active = true;
    state = 'idle';
    T.status.textContent = '';
    if (task === 'pointing') {
      beginPointingTrial();
      return;
    }
    if (task === 'fitts') {
      beginFittsTrial();
      return;
    }
    startLoop();
    beginTrial();
  }

  function beginCalibration() {
    if (!Storage.hasSession()) return;
    var existing = Storage.getTrials().filter(function (row) { return row.task === 'calibration'; });
    calIndex = existing.length;
    if (calIndex >= CALIBRATION_N) {
      resume(doneCallback);
      return;
    }
    T.prep.classList.add('hidden');
    T.block.classList.add('hidden');
    T.stage.classList.remove('hidden');
    active = true;
    state = 'idle';
    startLoop();
    startCalibrationTarget();
  }

  function startCalibrationTarget() {
    if (!active) return;
    path = [];
    state = 'calibration-aim';
    targetAt = performance.now();
    hideStimuli();
    T.target.classList.remove('hidden');
    T.aimCursor.classList.remove('hidden');
    T.stage.dataset.state = 'calibration-aim';
    T.stage.dataset.task = 'calibration';
    T.stage.dataset.trial = String(calIndex + 1);
    T.stage.dataset.stimulus = 'target';
    T.stage.dataset.practice = '1';
    T.status.textContent = '点击圆点';
    T.progress.textContent = '校准 ' + (calIndex + 1) + '/' + CALIBRATION_N;
  }

  function onPointerMove(event) {
    if (!active) return;
    var stageRect = T.stage.getBoundingClientRect();
    if (state === 'calibration-aim' || state === 'pointing-aim' || state === 'fitts-aim' || state === 'fitts-start' || state === 'tracking') {
      showAim(event, stageRect);
    }

    if (state === 'tracking') {
      var elapsed = performance.now() - trackingStartedAt;
      if (elapsed - trackingLastCursorSample >= TRAJECTORY_MIN_MS) {
        trackingCursorRows.push({
          subject_id: trackingTrialData.subject_id,
          session_id: trackingTrialData.session_id,
          task: 'tracking',
          trial_index: 1,
          sample_index: trackingCursorRows.length,
          t_ms: Math.round(elapsed),
          x: Math.round(event.clientX * 100) / 100,
          y: Math.round(event.clientY * 100) / 100,
          data_source: 'real'
        });
        trackingLastCursorSample = elapsed;
      }
      return;
    }

    if (state !== 'calibration-aim' && state !== 'pointing-aim' && state !== 'fitts-aim') return;
    var events = (typeof event.getCoalescedEvents === 'function') ? event.getCoalescedEvents() : [event];
    for (var i = 0; i < events.length; i += 1) {
      var sample = events[i] || event;
      var point = { x: sample.clientX, y: sample.clientY, t: performance.now() };
      var last = path[path.length - 1];
      if (!last || Math.hypot(point.x - last.x, point.y - last.y) > 0.5) {
        path.push(point);
      }
    }
  }

  function onCalibrationDown(event) {
    if (!active || state !== 'calibration-aim') return;
    event.preventDefault();
    var now = performance.now();
    var rect = T.target.getBoundingClientRect();
    var targetX = rect.left + rect.width / 2;
    var targetY = rect.top + rect.height / 2;
    var radius = rect.width / 2;
    var clickX = event.clientX;
    var clickY = event.clientY;
    var dx = clickX - targetX;
    var dy = clickY - targetY;
    var hit = (dx * dx + dy * dy <= radius * radius) ? 1 : 0;
    var travel = Math.max(0, Math.round(now - targetAt));
    var length = pathLength(clickX, clickY);
    var session = Storage.getSession();
    if (session) {
      Storage.addClick({
        subject_id: session.subject_id, session_id: session.session_id, task: 'calibration',
        trial_index: calIndex + 1, condition: 'calibration',
        target_x: Math.round(targetX * 100) / 100, target_y: Math.round(targetY * 100) / 100,
        target_r: Math.round(radius * 100) / 100,
        click_x: Math.round(clickX * 100) / 100, click_y: Math.round(clickY * 100) / 100,
        offset_x: Math.round(dx * 100) / 100, offset_y: Math.round(dy * 100) / 100,
        hit: hit, rt_ms: travel, movement_time_ms: travel, path_length_px: length,
        data_source: 'real'
      });
      Storage.addTrial({
        subject_id: session.subject_id, session_id: session.session_id, task: 'calibration',
        trial_index: calIndex + 1, stimulus_type: 'target', is_practice: 1,
        delay_ms: 0, rt_ms: travel, correct: hit, premature: 0, miss: 0,
        data_source: 'real', timestamp: new Date().toISOString()
      });
    }
    T.target.classList.add('hidden');
    state = 'calibration-wait';
    waitUntil = now + CALIBRATION_WAIT_MS;
    T.stage.dataset.state = 'calibration-wait';
    T.status.textContent = hit ? '已记录' : '未命中 · 已记录';
    T.progress.textContent = '校准 ' + (calIndex + 1) + '/' + CALIBRATION_N + ' 已完成';
  }

  function onPointingDown(event) {
    if (!active || state !== 'pointing-aim' || !targetGeom) return;
    event.preventDefault();
    var now = performance.now();
    // 抑制“上一次点击后新目标立即出现”造成的双击误采：前 100 ms 的点击不记录。
    if (now - targetAt < 100) return;
    var clickX = event.clientX;
    var clickY = event.clientY;
    var dx = clickX - targetGeom.x;
    var dy = clickY - targetGeom.y;
    var hit = (dx * dx + dy * dy <= targetGeom.r * targetGeom.r) ? 1 : 0;
    var travel = Math.max(0, Math.round(now - targetAt));
    path.push({ x: clickX, y: clickY, t: now });
    var length = pathLength(clickX, clickY);
    var session = Storage.getSession();
    if (session) {
      Storage.addClick({
        subject_id: session.subject_id, session_id: session.session_id, task: 'pointing',
        trial_index: trial.trial_index, condition: 'pointing',
        target_x: Math.round(targetGeom.x * 100) / 100, target_y: Math.round(targetGeom.y * 100) / 100,
        target_r: targetGeom.r,
        click_x: Math.round(clickX * 100) / 100, click_y: Math.round(clickY * 100) / 100,
        offset_x: Math.round(dx * 100) / 100, offset_y: Math.round(dy * 100) / 100,
        hit: hit, rt_ms: travel, movement_time_ms: travel, path_length_px: length,
        data_source: 'real'
      });
      Storage.addTrial({
        subject_id: session.subject_id, session_id: session.session_id, task: 'pointing',
        trial_index: trial.trial_index, stimulus_type: 'target', is_practice: trial.is_practice,
        delay_ms: 0, rt_ms: travel, correct: hit, premature: 0, miss: 0,
        data_source: 'real', timestamp: new Date().toISOString()
      });
      recordTrajectory('pointing', trial.trial_index, path, targetAt);
    }
    T.pointTarget.classList.add('hidden');
    T.stage.dataset.state = 'pointing-next';
    state = 'pointing-next';
    T.status.textContent = hit ? '已记录' : '落空 · 已记录';
    updateProgress();
    cursor += 1;
    if (cursor >= sequence.length) {
      completeTask();
      return;
    }
    if (Number(sequence[cursor].is_practice) === 0 && blockPending) {
      showBlock();
      return;
    }
    beginPointingTrial();
  }

  function fittsCandidates(stageRect, A, r) {
    var margin = 16;
    var startX = stageRect.left + stageRect.width / 2;
    var startY = stageRect.top + stageRect.height - 90;
    var minX = stageRect.left + margin + r;
    var maxX = stageRect.right - margin - r;
    var minY = stageRect.top + margin + r;
    var maxY = stageRect.bottom - margin - r;
    var candidates = [];
    // 在 5°–65° 内寻找仍在可用区域内、且振幅恰为 A 的目标位置。
    for (var deg = 5; deg <= 65; deg += 1) {
      var rad = deg * Math.PI / 180;
      for (var side = -1; side <= 1; side += 2) {
        var x = startX + side * A * Math.cos(rad);
        var y = startY - A * Math.sin(rad);
        if (x >= minX && x <= maxX && y >= minY && y <= maxY) {
          candidates.push({ x: x, y: y, angle_deg: deg });
        }
      }
    }
    return candidates;
  }

  function chooseFittsTarget(stageRect, A, r) {
    var candidates = fittsCandidates(stageRect, A, r);
    if (!candidates.length) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function abortFittsLayout() {
    active = false;
    cancelLoop();
    hideStimuli();
    state = 'prep';
    T.stage.classList.add('hidden');
    T.block.classList.add('hidden');
    T.prep.classList.remove('hidden');
    T.prepTitle.textContent = '窗口空间不足';
    T.prepText.textContent = '当前可用区域无法容纳 600 px 振幅的 Fitts 目标。请把窗口放大或进入全屏，然后点击下面的按钮重新检测；本次不会写入无效试次。';
    T.startBtn.textContent = '重新检测窗口';
    T.startBtn.disabled = false;
    T.status.textContent = '请扩大窗口或进入全屏';
  }

  function onFittsStartDown(event) {
    if (!active || state !== 'fitts-start' || !fittsStartCenter) return;
    event.preventDefault();
    event.stopPropagation();
    var now = performance.now();
    var stageRect = T.stage.getBoundingClientRect();
    var A = trial.A;
    var W = trial.W;
    var point = chooseFittsTarget(stageRect, A, W / 2);
    if (!point) {
      abortFittsLayout();
      return;
    }
    var x = point.x;
    var y = point.y;
    fittsTargetGeom = { x: x, y: y, r: W / 2, condition: trial.condition, A: A, W: W };
    T.fittsStart.classList.add('hidden');
    T.fittsTarget.style.width = W + 'px';
    T.fittsTarget.style.height = W + 'px';
    T.fittsTarget.style.left = (x - stageRect.left - W / 2) + 'px';
    T.fittsTarget.style.top = (y - stageRect.top - W / 2) + 'px';
    T.fittsTarget.classList.remove('hidden');
    T.aimCursor.classList.remove('hidden');
    path = [{ x: fittsStartCenter.x, y: fittsStartCenter.y, t: now }];
    fittsStartAt = now;
    state = 'fitts-aim';
    T.stage.dataset.state = 'fitts-aim';
    T.stage.dataset.stimulus = 'target';
    T.status.textContent = '点击目标';
  }

  function onFittsTargetDown(event) {
    if (!active || state !== 'fitts-aim' || !fittsTargetGeom) return;
    event.preventDefault();
    var now = performance.now();
    // MT < 100 ms 的点击无法代表一次指向运动；直接忽略，避免污染数据。
    if (now - fittsStartAt < 100) return;
    var clickX = event.clientX;
    var clickY = event.clientY;
    var dx = clickX - fittsTargetGeom.x;
    var dy = clickY - fittsTargetGeom.y;
    var hit = (dx * dx + dy * dy <= fittsTargetGeom.r * fittsTargetGeom.r) ? 1 : 0;
    var mt = Math.max(1, Math.round(now - fittsStartAt));
    path.push({ x: clickX, y: clickY, t: now });
    var length = pathLength(clickX, clickY);
    var session = Storage.getSession();
    if (session) {
      Storage.addClick({
        subject_id: session.subject_id, session_id: session.session_id, task: 'fitts',
        trial_index: trial.trial_index, condition: fittsTargetGeom.condition,
        target_x: Math.round(fittsTargetGeom.x * 100) / 100,
        target_y: Math.round(fittsTargetGeom.y * 100) / 100,
        target_r: fittsTargetGeom.r,
        click_x: Math.round(clickX * 100) / 100,
        click_y: Math.round(clickY * 100) / 100,
        offset_x: Math.round(dx * 100) / 100, offset_y: Math.round(dy * 100) / 100,
        hit: hit, rt_ms: mt, movement_time_ms: mt, path_length_px: length,
        data_source: 'real'
      });
      Storage.addTrial({
        subject_id: session.subject_id, session_id: session.session_id, task: 'fitts',
        trial_index: trial.trial_index, stimulus_type: 'target', is_practice: trial.is_practice,
        delay_ms: 0, rt_ms: mt, correct: hit, premature: 0, miss: 0,
        data_source: 'real', timestamp: new Date().toISOString()
      });
      recordTrajectory('fitts', trial.trial_index, path, fittsStartAt);
    }
    T.fittsTarget.classList.add('hidden');
    T.stage.dataset.state = 'fitts-next';
    state = 'fitts-next';
    T.status.textContent = hit ? '已记录' : '落空 · 已记录';
    updateProgress();
    cursor += 1;
    if (cursor >= sequence.length) {
      completeTask();
      return;
    }
    if (Number(sequence[cursor].is_practice) === 0 && blockPending) {
      showBlock();
      return;
    }
    beginFittsTrial();
  }

  function nextCalibration() {
    if (!active) return;
    if (calIndex + 1 >= CALIBRATION_N) {
      active = false;
      state = 'done';
      cancelLoop();
      T.target.classList.add('hidden');
      T.aimCursor.classList.add('hidden');
      T.stage.classList.add('hidden');
      T.status.textContent = '校准完成';
      resume(doneCallback);
      return;
    }
    calIndex += 1;
    startCalibrationTarget();
  }

  function onKeyDown(event) {
    if (!active || event.repeat) return;
    var key = String(event.key || '').toLowerCase();
    if (currentTask === 'stroop') {
      if (key === '1' || key === 'r') respondChoice('red', event);
      else if (key === '2' || key === 'g') respondChoice('green', event);
      else if (key === '3' || key === 'b') respondChoice('blue', event);
      return;
    }
    if (currentTask === 'nback') {
      if (key === 'm') respondChoice('match', event);
      else if (key === 'n') respondChoice('mismatch', event);
      return;
    }
    if (event.code !== 'Space' && event.key !== ' ') return;
    event.preventDefault();
    if (state === 'fixation' || state === 'delay') {
      registerPremature();
      return;
    }
    if (state === 'stimulus') {
      registerResponse();
    }
  }

  function onPrepStart() {
    if (!currentTask) return;
    global.UI.requestFullscreen();
    if (currentTask === 'calibration') {
      beginCalibration();
    } else {
      beginTask(currentTask);
    }
  }

  function onBlockStart() {
    if (state !== 'block') return;
    blockPending = false;
    T.block.classList.add('hidden');
    T.stage.classList.remove('hidden');
    state = 'idle';
    if (currentTask === 'pointing') {
      beginPointingTrial();
      return;
    }
    if (currentTask === 'fitts') {
      beginFittsTrial();
      return;
    }
    beginTrial();
  }

  function resume(onDone) {
    if (typeof onDone === 'function') doneCallback = onDone;
    if (!Storage.hasSession()) return;
    var c = Storage.counts();
    if (c.calibration < CALIBRATION_N) {
      showPrep('calibration');
      return;
    }
    if (c.srtFormal < SRT_FORMAL) {
      showPrep('srt');
      return;
    }
    if (c.gngFormal < GNG_FORMAL) {
      showPrep('gonogo');
      return;
    }
    if (c.pointingFormal < POINTING_FORMAL) {
      showPrep('pointing');
      return;
    }
    if (c.fittsFormal < FITTS_FORMAL) {
      showPrep('fitts');
      return;
    }
    if (c.trackingFormal < 1) {
      showPrep('tracking');
      return;
    }
    if (c.stroopFormal < STROOP_FORMAL) {
      showPrep('stroop');
      return;
    }
    if (c.nbackFormal < NBACK_FORMAL) {
      showPrep('nback');
      return;
    }
    finishAll();
  }

  function interruptTask(reason) {
    if (!active) return;
    var task = currentTask;
    active = false;
    cancelLoop();
    hideStimuli();
    state = 'prep';
    if (task) showPrep(task);
    T.prepTitle.textContent = '任务已中断';
    T.prepText.textContent = reason +
      ' 本次未完成的试次不会保存，已完成的试次会保留。请保持本标签页在前台，然后点击下方按钮重新开始。';
    T.startBtn.textContent = '重新开始';
    T.status.textContent = '任务已中断';
  }

  function onVisibilityChange() {
    if (document.hidden) interruptTask('检测到页面切换到后台。');
  }

  function onFullscreenChange() {
    if (active && !document.fullscreenElement) interruptTask('已退出全屏，任务区域尺寸可能已改变。');
  }

  // 移动端旋转屏幕或桌面拖拽窗口都会改变任务区域几何；
  // 刺激坐标依赖实时 rect，尺寸突变会污染数据，故与退出全屏同策略直接中断。
  // interruptTask 内部有 active 守卫，非任务状态下调用无副作用。
  function onResizeChange() {
    if (active) interruptTask('检测到窗口尺寸变化（如旋转屏幕），为保证刺激几何一致，任务已中断。');
  }

  function completeTask() {
    active = false;
    state = 'done';
    cancelLoop();
    hideStimuli();
    T.prep.classList.add('hidden');
    T.stage.classList.add('hidden');
    T.block.classList.add('hidden');
    T.status.textContent = '任务完成';
    var callback = doneCallback;
    resume(callback);
  }

  function finishAll() {
    active = false;
    state = 'done';
    cancelLoop();
    hideStimuli();
    T.prep.classList.add('hidden');
    T.stage.classList.add('hidden');
    T.block.classList.add('hidden');
    T.status.textContent = '全部完成';
    var callback = doneCallback;
    doneCallback = null;
    if (typeof callback === 'function') callback();
  }

  function init() {
    if (initialized) return;
    T.stage = $('taskStage');
    T.dot = $('taskDot');
    T.fixation = $('taskFixation');
    T.feedback = $('taskFeedback');
    T.target = $('calibrationTarget');
    T.pointTarget = $('pointingTarget');
    T.fittsStart = $('fittsStart');
    T.fittsTarget = $('fittsTarget');
    T.trackingTarget = $('trackingTarget');
    T.aimCursor = $('aimCursor');
    T.stroopWord = $('stroopWord');
    T.stroopButtons = $('stroopButtons');
    T.nbackLetter = $('nbackLetter');
    T.nbackButtons = $('nbackButtons');
    T.prep = $('taskPrep');
    T.prepTitle = $('taskPrepTitle');
    T.prepText = $('taskPrepText');
    T.startBtn = $('taskStartBtn');
    T.block = $('taskBlock');
    T.blockTitle = $('taskBlockTitle');
    T.blockText = $('taskBlockText');
    T.blockBtn = $('blockStartBtn');
    T.progress = $('taskProgress');
    T.status = $('taskStatus');
    T.title = $('taskTitle');

    T.startBtn.addEventListener('click', onPrepStart);
    T.blockBtn.addEventListener('click', onBlockStart);
    T.stage.addEventListener('pointermove', onPointerMove, { passive: true });
    T.stage.addEventListener('pointerdown', onPointingDown);
    T.stage.addEventListener('pointerdown', onFittsTargetDown);
    T.stroopButtons.addEventListener('pointerdown', onChoiceButtonsDown);
    T.nbackButtons.addEventListener('pointerdown', onChoiceButtonsDown);
    T.target.addEventListener('pointerdown', onCalibrationDown);
    T.fittsStart.addEventListener('pointerdown', onFittsStartDown);
    document.addEventListener('keydown', onKeyDown, { passive: false });
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('resize', onResizeChange);
    initialized = true;
  }

  global.Tasks = {
    init: init,
    resume: resume,
    isActive: function () { return active; }
  };
})(window);
