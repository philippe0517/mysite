/* motor-cog-probe — Phase 1 pointing task: statistics and Canvas figures.
 * Pure computation + programmatic Canvas drawing. No external assets or libraries.
 */
(function (global) {
  'use strict';

  var TARGET_RADIUS = 30;
  var MIN_MARGIN = 80;

  function mean(values) {
    if (!values.length) return null;
    var sum = 0;
    for (var i = 0; i < values.length; i += 1) sum += values[i];
    return sum / values.length;
  }

  function sampleSd(values) {
    if (values.length < 2) return 0;
    var m = mean(values);
    var sum = 0;
    for (var i = 0; i < values.length; i += 1) {
      var d = values[i] - m;
      sum += d * d;
    }
    return Math.sqrt(sum / (values.length - 1));
  }

  function randomTarget(stageRect, radius, margin) {
    var r = Number(radius) || TARGET_RADIUS;
    var m = Number(margin) || MIN_MARGIN;
    var minX = stageRect.left + m + r;
    var maxX = stageRect.right - m - r;
    var minY = stageRect.top + m + r;
    var maxY = stageRect.bottom - m - r;
    if (maxX < minX) {
      minX = maxX = stageRect.left + stageRect.width / 2;
    }
    if (maxY < minY) {
      minY = maxY = stageRect.top + stageRect.height / 2;
    }
    var x = minX + Math.random() * (maxX - minX);
    var y = minY + Math.random() * (maxY - minY);
    return {
      x: x,
      y: y,
      left: x - stageRect.left - r,
      top: y - stageRect.top - r,
      r: r
    };
  }

  function formalTrialMap(trials) {
    var map = {};
    (trials || []).forEach(function (trial) {
      if (trial.task === 'pointing' && Number(trial.is_practice) === 0) {
        map[String(trial.trial_index)] = true;
      }
    });
    return map;
  }

  function formalClicks(clicks, trials) {
    var formal = formalTrialMap(trials);
    return (clicks || []).filter(function (click) {
      return click.task === 'pointing' && formal[String(click.trial_index)];
    }).sort(function (a, b) {
      return Number(a.trial_index) - Number(b.trial_index);
    });
  }

  function emptyStats() {
    return {
      n: 0,
      hits: 0,
      hit_rate: null,
      mean_x: null,
      mean_y: null,
      bias_mag: null,
      bias_angle_deg: null,
      radial_rms: null,
      cov: null,
      ellipse: null,
      bandwidth_x: null,
      bandwidth_y: null,
      points: [],
      drift: [],
      max_abs: 40
    };
  }

  function compute(clicks, trials) {
    var rows = formalClicks(clicks, trials);
    var points = rows.map(function (click) {
      return {
        x: Number(click.offset_x),
        y: Number(click.offset_y),
        hit: Number(click.hit) === 1,
        trial: Number(click.trial_index)
      };
    }).filter(function (point) {
      return Number.isFinite(point.x) && Number.isFinite(point.y);
    });

    var n = points.length;
    if (!n) return emptyStats();

    var xs = points.map(function (point) { return point.x; });
    var ys = points.map(function (point) { return point.y; });
    var mx = mean(xs);
    var my = mean(ys);
    var bias = Math.hypot(mx, my);
    var angle = (Math.atan2(my, mx) * 180 / Math.PI + 360) % 360;
    if (bias < 0.5) angle = null;
    var radial = Math.sqrt(points.reduce(function (sum, point) {
      var dx = point.x - mx;
      var dy = point.y - my;
      return sum + dx * dx + dy * dy;
    }, 0) / n);

    var hits = points.filter(function (point) { return point.hit; }).length;

    var covXX = 0;
    var covYY = 0;
    var covXY = 0;
    if (n >= 2) {
      points.forEach(function (point) {
        var dx = point.x - mx;
        var dy = point.y - my;
        covXX += dx * dx;
        covYY += dy * dy;
        covXY += dx * dy;
      });
      covXX /= (n - 1);
      covYY /= (n - 1);
      covXY /= (n - 1);
    }

    var ellipse = { rx: 0, ry: 0, angle_rad: 0, angle_deg: 0 };
    if (n >= 2) {
      var trace = covXX + covYY;
      var det = covXX * covYY - covXY * covXY;
      var root = Math.sqrt(Math.max(0, trace * trace / 4 - det));
      var l1 = trace / 2 + root;
      var l2 = trace / 2 - root;
      ellipse = {
        rx: 2 * Math.sqrt(Math.max(0, l1)),
        ry: 2 * Math.sqrt(Math.max(0, l2)),
        angle_rad: 0.5 * Math.atan2(2 * covXY, covXX - covYY),
        angle_deg: 0
      };
      ellipse.angle_deg = (ellipse.angle_rad * 180 / Math.PI + 360) % 180;
    }

    var hx = Math.max(6, 1.06 * sampleSd(xs) * Math.pow(n, -0.2));
    var hy = Math.max(6, 1.06 * sampleSd(ys) * Math.pow(n, -0.2));

    var starts = [0, Math.ceil(n / 3), Math.ceil(2 * n / 3)];
    var drift = [];
    for (var s = 0; s < 3; s += 1) {
      var begin = starts[s];
      var end = (s === 2) ? n : starts[s + 1];
      var part = points.slice(begin, end);
      if (!part.length) continue;
      var sx = mean(part.map(function (point) { return point.x; }));
      var sy = mean(part.map(function (point) { return point.y; }));
      drift.push({
        label: '第 ' + (s + 1) + ' 段',
        start: part[0].trial,
        end: part[part.length - 1].trial,
        n: part.length,
        mean_x: sx,
        mean_y: sy
      });
    }

    var maxAbs = TARGET_RADIUS * 1.2;
    points.forEach(function (point) {
      maxAbs = Math.max(maxAbs, Math.abs(point.x), Math.abs(point.y));
    });
    maxAbs = Math.max(maxAbs, ellipse.rx, ellipse.ry);
    maxAbs = Math.ceil((maxAbs + 10) / 10) * 10;

    return {
      n: n,
      hits: hits,
      hit_rate: hits / n,
      mean_x: mx,
      mean_y: my,
      bias_mag: bias,
      bias_angle_deg: angle,
      radial_rms: radial,
      cov: { xx: covXX, yy: covYY, xy: covXY },
      ellipse: ellipse,
      bandwidth_x: hx,
      bandwidth_y: hy,
      points: points,
      drift: drift,
      max_abs: maxAbs
    };
  }

  function fmtPx(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return (Math.round(Number(value) * 10) / 10) + ' px';
  }

  function fmtDeg(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return (Math.round(Number(value) * 10) / 10) + '°';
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

  function plotBox(w, h, maxAbs) {
    var left = 48;
    var right = 18;
    var top = 34;
    var bottom = 44;
    var size = Math.min(w - left - right, h - top - bottom);
    var x = left + Math.max(0, (w - left - right - size) / 2);
    var y = top + Math.max(0, (h - top - bottom - size) / 2);
    var scale = size / (2 * maxAbs);
    return {
      x: x,
      y: y,
      size: size,
      scale: scale,
      mapX: function (value) { return x + (value + maxAbs) * scale; },
      mapY: function (value) { return y + (value + maxAbs) * scale; }
    };
  }

  function drawAxes(ctx, box, maxAbs, yLabel) {
    ctx.save();
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#7f929f';
    ctx.strokeStyle = '#1e2d38';
    ctx.lineWidth = 1;

    for (var i = 0; i <= 4; i += 1) {
      var value = -maxAbs + (2 * maxAbs) * i / 4;
      var px = box.mapX(value);
      var py = box.mapY(value);
      ctx.beginPath();
      ctx.moveTo(px, box.y);
      ctx.lineTo(px, box.y + box.size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(box.x, py);
      ctx.lineTo(box.x + box.size, py);
      ctx.stroke();
    }

    ctx.strokeStyle = '#3a5060';
    ctx.beginPath();
    ctx.moveTo(box.mapX(0), box.y);
    ctx.lineTo(box.mapX(0), box.y + box.size);
    ctx.moveTo(box.x, box.mapY(0));
    ctx.lineTo(box.x + box.size, box.mapY(0));
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('-' + maxAbs, box.x, box.y + box.size + 8);
    ctx.fillText('0', box.mapX(0), box.y + box.size + 8);
    ctx.fillText('+' + maxAbs, box.x + box.size, box.y + box.size + 8);
    ctx.fillText('X 偏移 (px)', box.x + box.size / 2, box.y + box.size + 24);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('+' + maxAbs, box.x - 6, box.mapY(maxAbs));
    ctx.fillText('0', box.x - 6, box.mapY(0));
    ctx.fillText('-' + maxAbs, box.x - 6, box.mapY(-maxAbs));
    ctx.save();
    ctx.translate(13, box.y + box.size / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillText(yLabel || 'Y 偏移（向下为正）', 0, 0);
    ctx.restore();
    ctx.restore();
  }

  function drawTargetRing(ctx, box, stats) {
    var cx = box.mapX(0);
    var cy = box.mapY(0);
    var radius = TARGET_RADIUS * box.scale;
    ctx.save();
    ctx.fillStyle = 'rgba(232, 240, 246, 0.07)';
    ctx.strokeStyle = '#526674';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = '#334654';
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy);
    ctx.lineTo(cx + 5, cy);
    ctx.moveTo(cx, cy - 5);
    ctx.lineTo(cx, cy + 5);
    ctx.stroke();
    ctx.restore();
  }

  function drawPoints(ctx, box, stats, ellipse) {
    var e = stats.ellipse;
    var cx = box.mapX(stats.mean_x);
    var cy = box.mapY(stats.mean_y);

    stats.points.forEach(function (point) {
      ctx.beginPath();
      ctx.arc(box.mapX(point.x), box.mapY(point.y), point.hit ? 3.4 : 3.8, 0, Math.PI * 2);
      ctx.fillStyle = point.hit ? '#3ddc84' : '#ff5a5f';
      ctx.fill();
      ctx.strokeStyle = '#071017';
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    if (ellipse && e && e.rx > 0 && e.ry > 0) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(e.angle_rad);
      ctx.strokeStyle = '#f3c969';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.ellipse(0, 0, e.rx * box.scale, e.ry * box.scale, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = '#f3c969';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy - 5);
    ctx.lineTo(cx + 5, cy + 5);
    ctx.moveTo(cx + 5, cy - 5);
    ctx.lineTo(cx - 5, cy + 5);
    ctx.stroke();
  }

  function drawLegend(ctx, w, stats, showEllipse) {
    var y = 15;
    var x = 52;
    ctx.save();
    ctx.font = '11px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#3ddc84';
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9aabb8';
    ctx.fillText('命中', x + 8, y);
    ctx.fillStyle = '#ff5a5f';
    ctx.beginPath();
    ctx.arc(x + 56, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9aabb8';
    ctx.fillText('落空', x + 64, y);
    ctx.fillStyle = '#f3c969';
    ctx.strokeStyle = '#f3c969';
    ctx.beginPath();
    ctx.moveTo(x + 112, y - 4);
    ctx.lineTo(x + 112, y + 4);
    ctx.moveTo(x + 108, y);
    ctx.lineTo(x + 116, y);
    ctx.stroke();
    ctx.fillStyle = '#9aabb8';
    ctx.fillText('均值', x + 121, y);
    if (showEllipse) {
      ctx.strokeStyle = '#f3c969';
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.ellipse(x + 174, y, 12, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#9aabb8';
      ctx.fillText('2σ 椭圆', x + 190, y);
    }
    ctx.restore();
    return y;
  }

  function drawScatter(id, stats, withEllipse) {
    var surface = setupCanvas(id);
    if (!surface) return false;
    var ctx = surface.ctx;
    var box = plotBox(surface.w, surface.h, stats.max_abs);
    drawAxes(ctx, box, stats.max_abs, 'Y 偏移（向下为正）');
    drawTargetRing(ctx, box, stats);
    drawPoints(ctx, box, stats, withEllipse);
    drawLegend(ctx, surface.w, stats, withEllipse);
    if (withEllipse && (!stats.ellipse || stats.ellipse.rx <= 0 || stats.ellipse.ry <= 0)) {
      ctx.save();
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle = '#f3c969';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('落点方差为 0，椭圆不可见', box.x + box.size / 2, box.y + box.size - 12);
      ctx.restore();
    }
    return true;
  }

  function heatColor(t) {
    var stops = [
      [7, 16, 23],
      [18, 60, 74],
      [30, 122, 99],
      [61, 220, 132],
      [243, 201, 105]
    ];
    var scaled = Math.max(0, Math.min(0.999, t)) * (stops.length - 1);
    var index = Math.floor(scaled);
    var frac = scaled - index;
    var a = stops[index];
    var b = stops[index + 1] || stops[index];
    return 'rgb(' +
      Math.round(a[0] + (b[0] - a[0]) * frac) + ',' +
      Math.round(a[1] + (b[1] - a[1]) * frac) + ',' +
      Math.round(a[2] + (b[2] - a[2]) * frac) + ')';
  }

  function drawHeatmap(id, stats) {
    var surface = setupCanvas(id);
    if (!surface) return false;
    var ctx = surface.ctx;
    var box = plotBox(surface.w, surface.h, stats.max_abs);
    var grid = 64;
    var values = new Float64Array(grid * grid);
    var maxDensity = 0;
    var hx = stats.bandwidth_x || 10;
    var hy = stats.bandwidth_y || 10;
    var i;
    var j;

    for (var gy = 0; gy < grid; gy += 1) {
      var vy = -stats.max_abs + (gy + 0.5) / grid * 2 * stats.max_abs;
      for (var gx = 0; gx < grid; gx += 1) {
        var vx = -stats.max_abs + (gx + 0.5) / grid * 2 * stats.max_abs;
        var sum = 0;
        for (i = 0; i < stats.points.length; i += 1) {
          var point = stats.points[i];
          var dx = (vx - point.x) / hx;
          var dy = (vy - point.y) / hy;
          sum += Math.exp(-0.5 * (dx * dx + dy * dy));
        }
        values[gy * grid + gx] = sum;
        if (sum > maxDensity) maxDensity = sum;
      }
    }

    var cell = box.size / grid;
    for (j = 0; j < grid; j += 1) {
      for (i = 0; i < grid; i += 1) {
        var density = maxDensity > 0 ? values[j * grid + i] / maxDensity : 0;
        ctx.fillStyle = heatColor(density);
        ctx.fillRect(box.x + i * cell, box.y + j * cell, Math.ceil(cell) + 0.5, Math.ceil(cell) + 0.5);
      }
    }

    drawTargetRing(ctx, box, stats);
    drawAxes(ctx, box, stats.max_abs, 'Y 偏移（向下为正）');

    ctx.save();
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#9aabb8';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('相对密度', box.x + 8, box.y + 14);
    var barX = box.x + 76;
    var barY = box.y + 9;
    var barW = 70;
    for (i = 0; i < barW; i += 1) {
      ctx.fillStyle = heatColor(i / barW);
      ctx.fillRect(barX + i, barY, 1, 8);
    }
    ctx.strokeStyle = '#3a5060';
    ctx.strokeRect(barX, barY, barW, 8);
    ctx.fillStyle = '#6f818e';
    ctx.fillText('低', barX, barY + 17);
    ctx.textAlign = 'right';
    ctx.fillText('高', barX + barW, barY + 17);
    ctx.restore();
    return true;
  }

  function drawDrift(id, stats) {
    var surface = setupCanvas(id);
    if (!surface) return false;
    var ctx = surface.ctx;
    var w = surface.w;
    var h = surface.h;
    var left = 52;
    var right = 18;
    var top = 30;
    var bottom = 48;
    var plotW = w - left - right;
    var plotH = h - top - bottom;
    var values = [];
    stats.drift.forEach(function (segment) {
      values.push(segment.mean_x, segment.mean_y, 0);
    });
    var minY = Math.min.apply(null, values);
    var maxY = Math.max.apply(null, values);
    var padY = Math.max(5, (maxY - minY) * 0.18);
    minY = Math.floor((minY - padY) / 5) * 5;
    maxY = Math.ceil((maxY + padY) / 5) * 5;
    if (maxY === minY) maxY = minY + 10;

    function mapX(index) {
      return left + (stats.drift.length <= 1 ? 0.5 : index / (stats.drift.length - 1)) * plotW;
    }
    function mapY(value) {
      return top + (maxY - value) / (maxY - minY) * plotH;
    }

    ctx.save();
    ctx.font = '11px system-ui, sans-serif';
    ctx.strokeStyle = '#1e2d38';
    ctx.lineWidth = 1;
    for (var g = 0; g <= 4; g += 1) {
      var val = minY + (maxY - minY) * g / 4;
      var py = mapY(val);
      ctx.beginPath();
      ctx.moveTo(left, py);
      ctx.lineTo(left + plotW, py);
      ctx.stroke();
      ctx.fillStyle = '#7f929f';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.round(val)), left - 6, py);
    }

    if (minY <= 0 && maxY >= 0) {
      ctx.strokeStyle = '#3a5060';
      ctx.beginPath();
      ctx.moveTo(left, mapY(0));
      ctx.lineTo(left + plotW, mapY(0));
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#7f929f';
    stats.drift.forEach(function (segment, index) {
      ctx.fillText(segment.label + ' (' + segment.start + '–' + segment.end + ')', mapX(index), top + plotH + 10);
    });
    ctx.fillText('试次三分段', left + plotW / 2, top + plotH + 30);

    ctx.save();
    ctx.translate(14, top + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillText('平均偏移 (px)', 0, 0);
    ctx.restore();

    function line(key, color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      stats.drift.forEach(function (segment, index) {
        var px = mapX(index);
        var py = mapY(segment[key]);
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      stats.drift.forEach(function (segment, index) {
        ctx.beginPath();
        ctx.arc(mapX(index), mapY(segment[key]), 3.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = '#0a1117';
        ctx.lineWidth = 1;
        ctx.stroke();
      });
    }

    line('mean_x', '#3ddc84');
    line('mean_y', '#f3c969');

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#3ddc84';
    ctx.fillRect(left + 8, 13, 10, 3);
    ctx.fillStyle = '#9aabb8';
    ctx.fillText('X 均值', left + 23, 15);
    ctx.fillStyle = '#f3c969';
    ctx.fillRect(left + 86, 13, 10, 3);
    ctx.fillStyle = '#9aabb8';
    ctx.fillText('Y 均值', left + 101, 15);
    ctx.restore();
    return true;
  }

  function drawAll(stats) {
    if (!stats || !stats.n) return false;
    drawScatter('pointingScatterCanvas', stats, false);
    drawScatter('pointingEllipseCanvas', stats, true);
    drawHeatmap('pointingHeatmapCanvas', stats);
    drawDrift('pointingDriftCanvas', stats);
    return true;
  }

  global.Pointing = {
    TARGET_RADIUS: TARGET_RADIUS,
    MIN_MARGIN: MIN_MARGIN,
    randomTarget: randomTarget,
    compute: compute,
    drawAll: drawAll,
    formalClicks: formalClicks,
    fmtPx: fmtPx,
    fmtDeg: fmtDeg
  };
})(window);


