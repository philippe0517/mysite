/* motor-cog-probe — Phase 2 Fitts task: statistics and Canvas figures.
 * ID = log2(A/W + 1) (Shannon form; Fitts 1954; MacKenzie 1992).
 * TP = mean(ID / MT), MT in seconds. No external libraries.
 */
(function (global) {
  'use strict';

  var CONDITIONS = [
    { name: 'A300_W40', A: 300, W: 40 },
    { name: 'A300_W80', A: 300, W: 80 },
    { name: 'A600_W40', A: 600, W: 40 },
    { name: 'A600_W80', A: 600, W: 80 }
  ];
  var COLORS = {
    A300_W40: '#3ddc84',
    A300_W80: '#63c7e8',
    A600_W40: '#f3c969',
    A600_W80: '#ff9b9e'
  };

  function byName(name) {
    for (var i = 0; i < CONDITIONS.length; i += 1) {
      if (CONDITIONS[i].name === name) return CONDITIONS[i];
    }
    return null;
  }

  function idFor(A, W) {
    return Math.log2(A / W + 1);
  }

  function mean(values) {
    if (!values.length) return null;
    var sum = 0;
    for (var i = 0; i < values.length; i += 1) sum += Number(values[i]);
    return sum / values.length;
  }

  function median(values) {
    if (!values.length) return null;
    var sorted = values.map(Number).sort(function (a, b) { return a - b; });
    var mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function formalMap(trials) {
    var map = {};
    (trials || []).forEach(function (trial) {
      if (trial.task === 'fitts' && Number(trial.is_practice) === 0) {
        map[String(trial.trial_index)] = true;
      }
    });
    return map;
  }

  function emptyStats() {
    return {
      n: 0, tp: null, r2: null, slope: null, intercept: null,
      excluded_miss: 0, excluded_fast: 0,
      points: [], conditions: [], min_id: 2, max_id: 4.2, max_mt: 1000
    };
  }

  function compute(clicks, trials) {
    var formal = formalMap(trials);
    var rows = (clicks || []).filter(function (click) {
      return click.task === 'fitts' && formal[String(click.trial_index)];
    });

    var excludedMiss = 0;
    var excludedFast = 0;
    var points = [];
    rows.forEach(function (click) {
      var cond = byName(click.condition);
      if (!cond) return;
      var mt = Number(click.movement_time_ms);
      if (Number(click.hit) !== 1) {
        excludedMiss += 1;
        return;
      }
      if (!Number.isFinite(mt) || mt < 100) {
        excludedFast += 1;
        return;
      }
      var id = idFor(cond.A, cond.W);
      points.push({
        trial: Number(click.trial_index),
        condition: cond.name,
        A: cond.A,
        W: cond.W,
        id: id,
        mt: mt,
        tp: id / (mt / 1000),
        hit: true
      });
    });

    if (!points.length) {
      var empty = emptyStats();
      empty.excluded_miss = excludedMiss;
      empty.excluded_fast = excludedFast;
      return empty;
    }

    var tp = mean(points.map(function (p) { return p.tp; }));
    var xs = points.map(function (p) { return p.id; });
    var ys = points.map(function (p) { return p.mt; });
    var mx = mean(xs);
    var my = mean(ys);
    var sxx = 0;
    var sxy = 0;
    points.forEach(function (p) {
      sxx += (p.id - mx) * (p.id - mx);
      sxy += (p.id - mx) * (p.mt - my);
    });
    var slope = sxx > 0 ? sxy / sxx : null;
    var intercept = slope === null ? null : my - slope * mx;
    var r2 = null;
    if (slope !== null) {
      var ssRes = 0;
      var ssTot = 0;
      points.forEach(function (p) {
        var predicted = intercept + slope * p.id;
        ssRes += (p.mt - predicted) * (p.mt - predicted);
        ssTot += (p.mt - my) * (p.mt - my);
      });
      r2 = ssTot > 0 ? 1 - ssRes / ssTot : null;
    }

    var conditions = CONDITIONS.map(function (cond) {
      var group = points.filter(function (p) { return p.condition === cond.name; });
      return {
        name: cond.name,
        A: cond.A,
        W: cond.W,
        id: idFor(cond.A, cond.W),
        n: group.length,
        mt_mean: mean(group.map(function (p) { return p.mt; })),
        mt_median: median(group.map(function (p) { return p.mt; })),
        values: group.map(function (p) { return p.mt; })
      };
    });

    var maxMt = Math.max.apply(null, ys.concat([300]));
    var minId = Math.min.apply(null, xs);
    var maxId = Math.max.apply(null, xs);

    return {
      n: points.length,
      tp: tp,
      r2: r2,
      slope: slope,
      intercept: intercept,
      excluded_miss: excludedMiss,
      excluded_fast: excludedFast,
      points: points,
      conditions: conditions,
      min_id: Math.floor((minId - 0.2) * 10) / 10,
      max_id: Math.ceil((maxId + 0.2) * 10) / 10,
      max_mt: Math.ceil((maxMt + 80) / 100) * 100
    };
  }

  function setupCanvas(id) {
    var canvas = document.getElementById(id);
    if (!canvas) return null;
    var dpr = global.devicePixelRatio || 1;
    var rect = canvas.getBoundingClientRect();
    var w = Math.max(280, Math.round(rect.width || 360));
    var h = Math.max(220, Math.round(rect.height || 260));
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

  function fmtMs(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return Math.round(Number(value)) + ' ms';
  }

  function fmt(value, digits) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return Number(value).toFixed(digits === undefined ? 2 : digits);
  }

  function drawScatter(id, stats) {
    var surface = setupCanvas(id);
    if (!surface) return false;
    var ctx = surface.ctx;
    var left = 54;
    var right = 22;
    var top = 36;
    var bottom = 46;
    var pw = surface.w - left - right;
    var ph = surface.h - top - bottom;
    var x0 = stats.min_id;
    var x1 = stats.max_id;
    var y0 = 0;
    var y1 = stats.max_mt;
    function mapX(v) { return left + (v - x0) / Math.max(0.001, x1 - x0) * pw; }
    function mapY(v) { return top + (y1 - v) / Math.max(1, y1 - y0) * ph; }

    ctx.save();
    ctx.font = '11px system-ui, sans-serif';
    ctx.strokeStyle = '#1e2d38';
    ctx.lineWidth = 1;
    var i;
    for (i = 0; i <= 5; i += 1) {
      var py = top + ph * i / 5;
      ctx.beginPath();
      ctx.moveTo(left, py);
      ctx.lineTo(left + pw, py);
      ctx.stroke();
      ctx.fillStyle = '#7f929f';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.round(y1 - (y1 - y0) * i / 5)), left - 6, py);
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
      ctx.fillText((x0 + (x1 - x0) * i / 5).toFixed(1), px, top + ph + 8);
    }
    ctx.fillStyle = '#9aabb8';
    ctx.textAlign = 'center';
    ctx.fillText('ID (bits)', left + pw / 2, top + ph + 27);
    ctx.save();
    ctx.translate(14, top + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('MT (ms)', 0, 0);
    ctx.restore();

    if (stats.slope !== null && stats.intercept !== null) {
      ctx.strokeStyle = '#e8f0f6';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(mapX(x0), mapY(stats.intercept + stats.slope * x0));
      ctx.lineTo(mapX(x1), mapY(stats.intercept + stats.slope * x1));
      ctx.stroke();
    }

    stats.points.forEach(function (point) {
      ctx.beginPath();
      ctx.arc(mapX(point.id), mapY(point.mt), 3.4, 0, Math.PI * 2);
      ctx.fillStyle = COLORS[point.condition] || '#3ddc84';
      ctx.fill();
      ctx.strokeStyle = '#071017';
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    var lx = left + 8;
    var ly = 16;
    CONDITIONS.forEach(function (cond, index) {
      var x = lx + index * 92;
      ctx.fillStyle = COLORS[cond.name];
      ctx.beginPath();
      ctx.arc(x, ly, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9aabb8';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(cond.name, x + 8, ly);
    });
    if (stats.r2 !== null) {
      ctx.fillStyle = '#f3c969';
      ctx.textAlign = 'right';
      ctx.fillText('R² = ' + fmt(stats.r2, 3), surface.w - 18, 16);
    }
    ctx.restore();
    return true;
  }

  function quartiles(values) {
    var sorted = values.slice().sort(function (a, b) { return a - b; });
    function q(p) {
      var pos = (sorted.length - 1) * p;
      var base = Math.floor(pos);
      var rest = pos - base;
      if (sorted[base + 1] !== undefined) {
        return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
      }
      return sorted[base];
    }
    return {
      min: sorted[0],
      q1: q(0.25),
      median: q(0.5),
      q3: q(0.75),
      max: sorted[sorted.length - 1]
    };
  }

  function drawBox(id, stats) {
    var surface = setupCanvas(id);
    if (!surface) return false;
    var ctx = surface.ctx;
    var left = 54;
    var right = 18;
    var top = 28;
    var bottom = 58;
    var pw = surface.w - left - right;
    var ph = surface.h - top - bottom;
    var maxMt = Math.max(300, stats.max_mt);
    function mapY(v) { return top + (maxMt - v) / maxMt * ph; }

    ctx.save();
    ctx.font = '11px system-ui, sans-serif';
    ctx.strokeStyle = '#1e2d38';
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
      ctx.fillText(String(Math.round(maxMt - maxMt * i / 4)), left - 6, py);
    }
    ctx.save();
    ctx.translate(14, top + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#9aabb8';
    ctx.textAlign = 'center';
    ctx.fillText('MT (ms)', 0, 0);
    ctx.restore();

    var colWidth = pw / stats.conditions.length;
    stats.conditions.forEach(function (cond, index) {
      var values = cond.values;
      var cx = left + colWidth * (index + 0.5);
      var half = Math.min(34, colWidth * 0.28);
      if (!values.length) {
        ctx.fillStyle = '#6f818e';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('n=0', cx, top + ph / 2);
      } else {
        var q = quartiles(values);
        ctx.strokeStyle = COLORS[cond.name] || '#3ddc84';
        ctx.fillStyle = 'rgba(61, 220, 132, 0.13)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.rect(cx - half, mapY(q.q3), half * 2, Math.max(1, mapY(q.q1) - mapY(q.q3)));
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx, mapY(q.min));
        ctx.lineTo(cx, mapY(q.max));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - half * 0.55, mapY(q.min));
        ctx.lineTo(cx + half * 0.55, mapY(q.min));
        ctx.moveTo(cx - half * 0.55, mapY(q.max));
        ctx.lineTo(cx + half * 0.55, mapY(q.max));
        ctx.stroke();
        ctx.strokeStyle = '#e8f0f6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - half, mapY(q.median));
        ctx.lineTo(cx + half, mapY(q.median));
        ctx.stroke();
        values.forEach(function (value, valueIndex) {
          var jitter = (((valueIndex * 37) % 11) - 5) * half * 0.025;
          ctx.beginPath();
          ctx.arc(cx + jitter, mapY(value), 2.2, 0, Math.PI * 2);
          ctx.fillStyle = COLORS[cond.name] || '#3ddc84';
          ctx.fill();
        });
      }
      ctx.fillStyle = '#9aabb8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(cond.name, cx, top + ph + 8);
      ctx.fillText('n=' + cond.n, cx, top + ph + 23);
    });
    ctx.restore();
    return true;
  }

  function drawAll(stats) {
    if (!stats || !stats.n) return false;
    drawScatter('fittsRegressionCanvas', stats);
    drawBox('fittsBoxCanvas', stats);
    return true;
  }

  global.Fitts = {
    CONDITIONS: CONDITIONS,
    compute: compute,
    drawAll: drawAll,
    idFor: idFor,
    fmt: fmt,
    fmtMs: fmtMs
  };
})(window);

