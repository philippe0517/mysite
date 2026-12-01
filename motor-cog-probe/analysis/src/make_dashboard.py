# -*- coding: utf-8 -*-
"""make_dashboard.py — 生成离线交互式结果仪表盘（dashboard.html）。

数据源：analysis/results/ 下 run_all.py 的输出（model_summary.json、features.csv）。
输出：analysis/results/dashboard.html——单文件、数据内嵌 JSON、零外部资源、
无动画/过渡（与实验端一致的确定性约束）、系统字体。

用法：python analysis/src/make_dashboard.py
"""
import csv
import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RESULTS = ROOT / "analysis" / "results"

# 结果页展示的特征中文名（与 data_dictionary 一一对应；未列出的用原名）。
FEATURE_LABELS = {
    "n_valid": "有效试次数",
    "rt_median": "RT 中位数",
    "rt_mean": "RT 均值",
    "rt_sd": "RT 标准差",
    "rt_cv": "RT 变异系数",
    "omission_rate": "漏按率",
    "commission_rate": "误按率",
    "fatigue_slope": "疲劳斜率",
    "practice_slope": "练习斜率",
    "hit_rate": "命中率",
    "bias_mag": "系统偏差大小",
    "bias_angle_deg": "偏差方向角",
    "radial_rms": "随机误差 RMS",
    "fitts_tp": "Fitts 吞吐量",
    "fitts_r2": "Fitts R²",
    "path_efficiency": "路径效率",
    "peak_velocity": "峰值速度",
    "reversals": "方向反转率",
    "jerk_rms": "加加速度 RMS",
    "tracking_in_target": "追踪目标内占比",
    "tracking_lag_ms": "追踪互相关滞后",
}

DISTRIBUTION_TOP = 8  # 分布浏览器下拉只列重要性前 8 的特征


def load_inputs():
    summary = json.loads((RESULTS / "model_summary.json").read_text(encoding="utf-8"))
    with open(RESULTS / "features.csv", encoding="utf-8", newline="") as handle:
        rows = list(csv.DictReader(handle))
    return summary, rows


def build_payload(summary, rows):
    """精简内嵌数据：只保留仪表盘需要的字段，避免整份 JSON 冗长。"""
    importance = [
        {"feature": name, "cohen_d": round(float(summary["cohen_d"].get(name, 0.0)), 3),
         "rf_importance": round(float(value), 4)}
        for name, value in summary["rf_importance"].items()
    ]
    importance.sort(key=lambda item: item["rf_importance"], reverse=True)

    feature_names = list(FEATURE_LABELS.keys())
    distributions = {}
    for name in feature_names:
        groups = {"fatigue": [], "normal": []}
        for row in rows:
            group = row.get("group")
            if group in groups:
                try:
                    groups[group].append(round(float(row[name]), 4))
                except (TypeError, ValueError):
                    continue
        distributions[name] = groups

    logistic = summary["logistic"]
    forest = summary["random_forest"]
    permutation = summary["permutation"]
    bootstrap = summary["bootstrap"]
    return {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "n_subjects": summary["n_subjects"],
        "n_fatigue": summary["n_fatigue"],
        "n_normal": summary["n_normal"],
        "cv": summary["cv"],
        "logistic": {"auc": round(logistic["auc"], 3), "sensitivity": round(logistic["sensitivity"], 3),
                     "specificity": round(logistic["specificity"], 3), "f1": round(logistic["f1"], 3)},
        "random_forest": {"auc": round(forest["auc"], 3), "sensitivity": round(forest["sensitivity"], 3),
                          "specificity": round(forest["specificity"], 3), "f1": round(forest["f1"], 3)},
        "permutation": {"n": permutation["n"], "p_value": float("%.4g" % permutation["p_value"]),
                        "null_auc_mean": round(permutation["null_auc_mean"], 3)},
        "bootstrap": {"n": bootstrap["n"], "auc_ci95": [round(v, 3) for v in bootstrap["auc_ci95"]]},
        "roc": {"fpr": [round(v, 4) for v in summary["roc"]["fpr"]],
                "tpr": [round(v, 4) for v in summary["roc"]["tpr"]]},
        "importance": importance,
        "labels": FEATURE_LABELS,
        "distributions": distributions,
        "distribution_order": [item["feature"] for item in importance[:DISTRIBUTION_TOP]],
    }


HTML_TEMPLATE = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="referrer" content="no-referrer">
<title>结果仪表盘 · motor-cog-probe</title>
<style>
  :root { color-scheme: dark; --bg:#05080c; --panel:rgba(13,20,28,.85); --line:rgba(140,182,212,.16);
    --text:#eaf2f8; --muted:#9db1c0; --quiet:#6a7f8e; --accent:#35e0a6; --amber:#f2c66d; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--text); font-family:system-ui,-apple-system,"Segoe UI",sans-serif;
    line-height:1.55; -webkit-font-smoothing:antialiased;
    background-image: radial-gradient(900px 500px at 50% -8%, rgba(53,224,166,.06), transparent 65%),
      linear-gradient(rgba(126,168,198,.04) 1px, transparent 1px),
      linear-gradient(90deg, rgba(126,168,198,.04) 1px, transparent 1px);
    background-size:auto,44px 44px,44px 44px; }
  main { max-width:960px; margin:0 auto; padding:64px 24px 48px; }
  .eyebrow { color:var(--accent); font-size:12px; font-weight:650; letter-spacing:.16em; text-transform:uppercase; margin:0 0 10px; }
  h1 { margin:0 0 8px; font-size:clamp(1.7rem,3.6vw,2.4rem); font-weight:750; letter-spacing:-.02em; }
  .lead { margin:0 0 34px; color:var(--muted); font-size:14.5px; }
  .metrics { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px; margin-bottom:26px; }
  .metric { padding:16px 18px; border:1px solid var(--line); border-radius:14px; background:var(--panel); }
  .metric span { display:block; color:var(--quiet); font-size:11.5px; letter-spacing:.06em; }
  .metric strong { display:block; margin-top:6px; font-size:1.55rem; font-weight:750; color:var(--accent); font-variant-numeric:tabular-nums; }
  .metric small { display:block; color:var(--muted); font-size:11.5px; margin-top:2px; }
  section { margin:26px 0; padding:22px 24px 20px; border:1px solid var(--line); border-radius:16px; background:var(--panel); }
  section h2 { margin:0 0 4px; font-size:1.08rem; font-weight:700; }
  section p.desc { margin:0 0 14px; color:var(--muted); font-size:12.5px; }
  canvas { width:100%; height:300px; display:block; }
  select { min-height:40px; padding:8px 12px; margin-bottom:12px; border:1px solid var(--line);
    border-radius:10px; background:rgba(5,9,14,.85); color:var(--text); font:inherit; font-size:15px; }
  footer { margin-top:34px; padding-top:18px; border-top:1px solid var(--line); color:var(--quiet); font-size:12px; }
  @media (max-width:640px) { main{padding:44px 16px 36px;} .metrics{grid-template-columns:repeat(2,minmax(0,1fr));} canvas{height:240px;} }
</style>
</head>
<body>
<main>
  <p class="eyebrow">motor-cog-probe · 结果仪表盘</p>
  <h1>疲劳分组分类结果</h1>
  <p class="lead">数据为程序化合成样本（24 名虚拟被试，疲劳组/正常组各 12），交互为留一法交叉验证。所有数据内嵌于本文件，完全离线。</p>

  <div class="metrics" id="metrics"></div>

  <section>
    <h2>ROC 曲线（Logistic 回归）</h2>
    <p class="desc">留一法交叉验证下的聚合 ROC；对角虚线为随机基线。</p>
    <canvas id="rocCanvas"></canvas>
  </section>

  <section>
    <h2>特征重要性（随机森林）</h2>
    <p class="desc">按基尼重要性降序；右侧标注组间 Cohen's d（正值为疲劳组更高）。</p>
    <canvas id="importanceCanvas"></canvas>
  </section>

  <section>
    <h2>特征分布浏览器</h2>
    <p class="desc">疲劳组（翡翠）与正常组（琥珀）的直方图；虚线为各组均值。</p>
    <select id="featureSelect" aria-label="选择特征"></select>
    <canvas id="distCanvas"></canvas>
  </section>

  <footer>
    <p>生成时间：__GENERATED_AT__ · 特征 21 项 · 分类器 Logistic / RandomForest · 本页无外部资源、无动画</p>
    <p>完整方法与解释见 final_report.md；本页仅用于快速浏览。</p>
  </footer>
</main>
<script>
"use strict";
var DATA = __DATA__;

function drawAxes(ctx, w, h, pad, xMax, yMax, xLabel) {
  ctx.strokeStyle = "rgba(140,182,212,.25)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t);
  ctx.lineTo(pad.l, h - pad.b);
  ctx.lineTo(w - pad.r, h - pad.b);
  ctx.stroke();
  ctx.fillStyle = "rgba(157,177,192,.9)";
  ctx.font = "11px system-ui";
  ctx.fillText(xLabel, w - pad.r - ctx.measureText(xLabel).width, h - pad.b + 18);
  ctx.fillText("0", pad.l - 10, h - pad.b + 4);
  if (yMax) ctx.fillText(String(yMax), pad.l - 24, pad.t + 4);
  if (xMax) ctx.fillText(String(xMax), w - pad.r - 12, h - pad.b + 4);
}

function prepCanvas(id) {
  var canvas = document.getElementById(id);
  var ratio = window.devicePixelRatio || 1;
  var w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  var ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx: ctx, w: w, h: h };
}

function drawRoc() {
  var view = prepCanvas("rocCanvas");
  var ctx = view.ctx, w = view.w, h = view.h;
  var pad = { l: 46, r: 20, t: 14, b: 34 };
  drawAxes(ctx, w, h, pad, 1, 1, "假阳性率 FPR");
  var plotW = w - pad.l - pad.r, plotH = h - pad.t - pad.b;
  ctx.save();
  ctx.strokeStyle = "rgba(150,196,226,.35)";
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(pad.l, h - pad.b);
  ctx.lineTo(w - pad.r, pad.t);
  ctx.stroke();
  ctx.restore();
  var fpr = DATA.roc.fpr, tpr = DATA.roc.tpr;
  ctx.strokeStyle = "#35e0a6";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (var i = 0; i < fpr.length; i += 1) {
    var x = pad.l + fpr[i] * plotW;
    var y = h - pad.b - tpr[i] * plotH;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = "#35e0a6";
  for (var j = 0; j < fpr.length; j += 1) {
    ctx.beginPath();
    ctx.arc(pad.l + fpr[j] * plotW, h - pad.b - tpr[j] * plotH, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#eaf2f8";
  ctx.font = "600 12px system-ui";
  ctx.fillText("AUC = " + DATA.logistic.auc.toFixed(3), pad.l + 10, pad.t + 16);
}

function drawImportance() {
  var view = prepCanvas("importanceCanvas");
  var ctx = view.ctx, w = view.w, h = view.h;
  var pad = { l: 46, r: 96, t: 14, b: 30 };
  var items = DATA.importance.slice(0, 10);
  var rowH = (h - pad.t - pad.b) / items.length;
  var maxImp = items[0].rf_importance || 1;
  items.forEach(function (item, index) {
    var y = pad.t + index * rowH;
    var barH = Math.max(6, rowH - 10);
    var barW = (item.rf_importance / maxImp) * (w - pad.l - pad.r);
    ctx.fillStyle = index === 0 ? "#35e0a6" : "rgba(53,224,166,.55)";
    ctx.fillRect(pad.l, y + 4, barW, barH);
    ctx.fillStyle = "rgba(157,177,192,.95)";
    ctx.font = "11px system-ui";
    ctx.fillText(item.feature, pad.l + 4, y + barH - 1);
    ctx.fillStyle = "#f2c66d";
    var label = "d=" + item.cohen_d.toFixed(2);
    ctx.fillText(label, w - pad.r + 12, y + barH - 1);
  });
}

function featureLabel(name) { return (DATA.labels && DATA.labels[name]) || name; }

function drawDistribution(name) {
  var view = prepCanvas("distCanvas");
  var ctx = view.ctx, w = view.w, h = view.h;
  var pad = { l: 46, r: 20, t: 14, b: 34 };
  var groups = DATA.distributions[name] || { fatigue: [], normal: [] };
  var all = groups.fatigue.concat(groups.normal);
  if (!all.length) return;
  var min = Math.min.apply(null, all), max = Math.max.apply(null, all);
  if (max === min) { max = min + 1; }
  var bins = 12;
  var counts = { fatigue: new Array(bins).fill(0), normal: new Array(bins).fill(0) };
  all = null;
  Object.keys(counts).forEach(function (group) {
    groups[group].forEach(function (value) {
      var index = Math.min(bins - 1, Math.floor((value - min) / (max - min) * bins));
      counts[group][index] += 1;
    });
  });
  var maxCount = Math.max.apply(null, counts.fatigue.concat(counts.normal)) || 1;
  var plotW = w - pad.l - pad.r, plotH = h - pad.t - pad.b;
  var binW = plotW / bins;
  function mean(a) { var s = 0; a.forEach(function (v) { s += v; }); return a.length ? s / a.length : null; }
  drawAxes(ctx, w, h, pad, Math.round(max * 100) / 100, maxCount, featureLabel(name) + "（" + min.toFixed(2) + "–" + max.toFixed(2) + "）");
  [["normal", "rgba(242,198,109,.75)"], ["fatigue", "rgba(53,224,166,.8)"]].forEach(function (pair) {
    var group = pair[0], color = pair[1];
    for (var b = 0; b < bins; b += 1) {
      var barH = counts[group][b] / maxCount * (plotH - 8);
      if (!barH) continue;
      ctx.fillStyle = color;
      ctx.fillRect(pad.l + b * binW + 2, h - pad.b - barH, binW - 4, barH);
    }
    var m = mean(groups[group]);
    if (m !== null) {
      var mx = pad.l + (m - min) / (max - min) * plotW;
      ctx.save();
      ctx.strokeStyle = group === "fatigue" ? "#35e0a6" : "#f2c66d";
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(mx, pad.t); ctx.lineTo(mx, h - pad.b);
      ctx.stroke();
      ctx.restore();
    }
  });
  ctx.font = "12px system-ui";
  ctx.fillStyle = "#35e0a6";
  ctx.fillText("■ 疲劳组 n=" + DATA.n_fatigue, pad.l + 4, pad.t + 14);
  ctx.fillStyle = "#f2c66d";
  ctx.fillText("■ 正常组 n=" + DATA.n_normal, pad.l + 150, pad.t + 14);
}

function renderMetrics() {
  var container = document.getElementById("metrics");
  var items = [
    ["Logistic AUC", DATA.logistic.auc.toFixed(3), "敏感度 " + DATA.logistic.sensitivity.toFixed(2) + " · 特异度 " + DATA.logistic.specificity.toFixed(2)],
    ["随机森林 AUC", DATA.random_forest.auc.toFixed(3), "F1 " + DATA.random_forest.f1.toFixed(2)],
    ["置换检验 p", DATA.permutation.p_value, DATA.permutation.n + " 次置换 · 零假设 AUC≈" + DATA.permutation.null_auc_mean.toFixed(2)],
    ["AUC 95% CI", DATA.bootstrap.auc_ci95[0].toFixed(2) + "–" + DATA.bootstrap.auc_ci95[1].toFixed(2), DATA.bootstrap.n + " 次 bootstrap · " + DATA.n_subjects + " 名被试"]
  ];
  container.innerHTML = items.map(function (item) {
    return '<div class="metric"><span>' + item[0] + '</span><strong>' + item[1] + '</strong><small>' + item[2] + '</small></div>';
  }).join("");
}

function init() {
  renderMetrics();
  drawRoc();
  drawImportance();
  var select = document.getElementById("featureSelect");
  DATA.distribution_order.forEach(function (name) {
    var option = document.createElement("option");
    option.value = name;
    option.textContent = featureLabel(name);
    select.appendChild(option);
  });
  select.addEventListener("change", function () { drawDistribution(select.value); });
  drawDistribution(DATA.distribution_order[0]);
  window.addEventListener("resize", function () {
    drawRoc();
    drawImportance();
    drawDistribution(select.value);
  });
}
init();
</script>
</body>
</html>
"""


def main():
    summary, rows = load_inputs()
    payload = build_payload(summary, rows)
    html_text = (HTML_TEMPLATE
                 .replace("__GENERATED_AT__", payload["generated_at"])
                 .replace("__DATA__", json.dumps(payload, ensure_ascii=False)))
    output = RESULTS / "dashboard.html"
    output.write_text(html_text, encoding="utf-8")
    print(f"dashboard: {output} ({output.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
