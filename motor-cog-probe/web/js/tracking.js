/* motor-cog-probe — Phase 3 tracking metrics and Canvas figure.
 * Lissajous tracking: target radius 40 px, period 6 s, duration 30 s.
 * Input rows are cursor (task=tracking) and target (task=tracking_target).
 */
(function (global) {
  'use strict';

  var TARGET_RADIUS = 40;
  var DURATION_MS = 30000;

  function mean(values) {
    if (!values.length) return null;
    var sum = 0;
    for (var i = 0; i < values.length; i += 1) sum += Number(values[i]);
    return sum / values.length;
  }

  function rowsFor(rows, task) {
    return (rows || []).filter(function (row) { return row.task === task; })
      .sort(function (a, b) { return Number(a.t_ms) - Number(b.t_ms); });
  }

  function interpolate(rows, t, key) {
    if (!rows.length) return null;
    if (t <= Number(rows[0].t_ms)) return Number(rows[0][key]);
    var last = rows[rows.length - 1];
    if (t >= Number(last.t_ms)) return Number(last[key]);
    var lo = 0;
    var hi = rows.length - 1;
    while (hi - lo > 1) {
      var mid = (lo + hi) >> 1;
      if (Number(rows[mid].t_ms) <= t) lo = mid;
      else hi = mid;
    }
    var a = rows[lo];
    var b = rows[hi];
    var ta = Number(a.t_ms);
    var tb = Number(b.t_ms);
    var frac = (t - ta) / Math.max(1, tb - ta);
    return Number(a[key]) + (Number(b[key]) - Number(a[key])) * frac;
  }

  function compute(trajectories) {
    var cursor = rowsFor(trajectories, 'tracking');
    var target = rowsFor(trajectories, 'tracking_target');
    if (!cursor.length || !target.length) {
      return {
        n: 0, in_target: null, mean_error: null, lag_ms: null,
        duration: 0, error_curve: [], target_radius: TARGET_RADIUS
      };
    }

    var start = Math.max(Number(cursor[0].t_ms), Number(target[0].t_ms));
    var end = Math.min(Number(cursor[cursor.length - 1].t_ms), Number(target[target.length - 1].t_ms));
    if (end <= start) {
      start = Math.min(Number(cursor[0].t_ms), Number(target[0].t_ms));
      end = Math.max(Number(cursor[cursor.length - 1].t_ms), Number(target[target.length - 1].t_ms));
    }

    var step = 10;
    var times = [];
    var errors = [];
    var inCount = 0;
    var total = 0;
    for (var t = start; t <= end; t += step) {
      var cx = interpolate(cursor, t, 'x');
      var cy = interpolate(cursor, t, 'y');
      var tx = interpolate(target, t, 'x');
      var ty = interpolate(target, t, 'y');
      if (cx === null || cy === null || tx === null || ty === null) continue;
      var d = Math.hypot(cx - tx, cy - ty);
      times.push(t - start);
      errors.push(d);
      total += 1;
      if (d <= TARGET_RADIUS) inCount += 1;
    }

    var lag = estimateLag(cursor, target, start, end);
    return {
      n: total,
      in_target: total ? inCount / total : null,
      mean_error: mean(errors),
      lag_ms: lag,
      duration: end - start,
      error_curve: times.map(function (time, index) {
        return { t_ms: time, error: errors[index] };
      }),
      target_radius: TARGET_RADIUS
    };
  }

  function estimateLag(cursor, target, start, end) {
    var step = 10;
    var maxLag = 500;
    var xs = [];
    var ys = [];
    for (var t = start; t <= end; t += step) {
      var cx = interpolate(cursor, t, 'x');
      var tx = interpolate(target, t, 'x');
      if (cx === null || tx === null) continue;
      xs.push(cx);
      ys.push(tx);
    }
    if (xs.length < 10) return null;
    var meanX = mean(xs);
    var meanY = mean(ys);
    var bestLag = 0;
    var best = -Infinity;
    var maxShift = Math.min(Math.floor(maxLag / step), xs.length - 1);
    for (var shift = -maxShift; shift <= maxShift; shift += 1) {
      var sum = 0;
      var count = 0;
      for (var i = 0; i < xs.length; i += 1) {
        var j = i + shift;
        if (j < 0 || j >= xs.length) continue;
        sum += (xs[i] - meanX) * (ys[j] - meanY);
        count += 1;
      }
      if (count > 0 && sum / count > best) {
        best = sum / count;
        bestLag = shift * step;
      }
    }
    return bestLag;
  }

  function setupCanvas(id) {
    var canvas = document.getElementById(id);
    if (!canvas) return null;
    var dpr = global.devicePixelRatio || 1;
    var rect = canvas.getBoundingClientRect();
    var w = Math.max(280, Math.round(rect.width || 360));
    var h = Math.max(200, Math.round(rect.height || 240));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0a1117';
    ctx.fillRect(0, 0, w, h);
    return { ctx: ctx, w: w, h: h };
  }

  function drawError(id, stats) {
    var surface = setupCanvas(id);
    if (!surface || !stats.error_curve.length) return false;
    var ctx = surface.ctx;
    var left = 52;
    var right = 18;
    var top = 30;
    var bottom = 44;
    var pw = surface.w - left - right;
    var ph = surface.h - top - bottom;
    var maxT = Math.max(1000, stats.duration);
    var maxY = Math.max(80, Math.ceil(Math.max.apply(null, stats.error_curve.map(function (p) { return p.error; })) / 20) * 20);
    function mapX(t) { return left + t / maxT * pw; }
    function mapY(v) { return top + (maxY - v) / maxY * ph; }

    ctx.save();
    ctx.font = '11px system-ui, sans-serif';
    ctx.strokeStyle = '#1e2d38';
    ctx.lineWidth = 1;
    var i;
    for (i = 0; i <= 4; i += 1) {
      var py = top + ph * i / 4;
      ctx.beginPath();
      ctx.moveTo(left, py);
      ctx.lineTo(left + pw, py);
      ctx.stroke();
      ctx.fillStyle = '#7f929f';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.round(maxY - maxY * i / 4)), left - 6, py);
    }
    for (i = 0; i <= 5; i += 1) {
      var px = left + pw * i / 5;
      ctx.beginPath();
      ctx.moveTo(px, top);
      ctx.lineTo(px, top + ph);
      ctx.stroke();
      ctx.fillStyle = '#7f929f';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText((maxT * i / 5000).toFixed(0) + 's', px, top + ph + 8);
    }
    ctx.fillStyle = '#9aabb8';
    ctx.textAlign = 'center';
    ctx.fillText('时间 (s)', left + pw / 2, top + ph + 26);
    ctx.save();
    ctx.translate(14, top + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('距离误差 (px)', 0, 0);
    ctx.restore();

    ctx.strokeStyle = 'rgba(243, 201, 105, 0.55)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(left, mapY(stats.target_radius));
    ctx.lineTo(left + pw, mapY(stats.target_radius));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#9aabb8';
    ctx.textAlign = 'left';
    ctx.fillText('目标半径 ' + stats.target_radius + ' px', left + 6, mapY(stats.target_radius) - 7);

    ctx.strokeStyle = '#3ddc84';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    stats.error_curve.forEach(function (point, index) {
      var x = mapX(point.t_ms);
      var y = mapY(point.error);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();
    return true;
  }

  function fmtPct(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return (Number(value) * 100).toFixed(1) + '%';
  }

  function fmtPx(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return (Math.round(Number(value) * 10) / 10) + ' px';
  }

  function fmtMs(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return Math.round(Number(value)) + ' ms';
  }

  global.Tracking = {
    TARGET_RADIUS: TARGET_RADIUS,
    DURATION_MS: DURATION_MS,
    compute: compute,
    drawError: drawError,
    fmtPct: fmtPct,
    fmtPx: fmtPx,
    fmtMs: fmtMs
  };
})(window);

