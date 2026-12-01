"""Create the ten analysis figures (300 dpi PNG)."""

from __future__ import annotations

from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from matplotlib.patches import Ellipse
from sklearn.metrics import auc, roc_curve

from features import FEATURES

FATIGUE = "#c44e52"
NORMAL = "#4c72b0"
COLORS = {"fatigue": FATIGUE, "normal": NORMAL}


def _style():
    plt.rcParams.update({
        "figure.dpi": 120,
        "savefig.dpi": 300,
        "font.size": 9,
        "axes.titlesize": 10,
        "axes.labelsize": 9,
        "legend.fontsize": 8,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.grid": True,
        "grid.alpha": 0.25,
    })


def _save(fig, out_dir, name):
    fig.tight_layout()
    fig.savefig(out_dir / name, dpi=300, bbox_inches="tight")
    plt.close(fig)


def _ellipse(ax, x, y, color, label):
    if len(x) < 3:
        return
    cov = np.cov(np.vstack([x, y]))
    vals, vecs = np.linalg.eigh(cov)
    order = vals.argsort()[::-1]
    vals, vecs = vals[order], vecs[:, order]
    angle = np.degrees(np.arctan2(vecs[1, 0], vecs[0, 0]))
    width, height = 2 * 2 * np.sqrt(np.maximum(vals, 0))
    ax.add_patch(Ellipse((np.mean(x), np.mean(y)), width, height, angle=angle,
                         fill=False, color=color, lw=1.5, label=label))


def fig01_rt_boxplot(trials, out):
    fig, axes = plt.subplots(1, 2, figsize=(7.2, 3.2))
    for ax, task, title in zip(axes, ["srt", "gonogo"], ["Simple RT", "Go/No-Go RT"]):
        subset = trials[(trials["task"] == task) & trials["rt_ms"].notna()]
        data = [subset[subset["group"] == g]["rt_ms"].astype(float).values for g in ["normal", "fatigue"]]
        bp = ax.boxplot(data, patch_artist=True, widths=0.55, tick_labels=["normal", "fatigue"])
        for patch, group in zip(bp["boxes"], ["normal", "fatigue"]):
            patch.set_facecolor(COLORS[group])
            patch.set_alpha(0.65)
        ax.set_title(title)
        ax.set_ylabel("RT (ms)")
    _save(fig, out, "fig01_rt_boxplot.png")


def fig02_rt_curve(trials, out):
    subset = trials[(trials["task"] == "srt") & trials["rt_ms"].notna()].copy()
    fig, ax = plt.subplots(figsize=(7.2, 3.2))
    for group in ["normal", "fatigue"]:
        part = subset[subset["group"] == group]
        grouped = part.groupby("trial_index")["rt_ms"].agg(["mean", "sem"]).sort_index()
        ax.plot(grouped.index, grouped["mean"], color=COLORS[group], label=group)
        ax.fill_between(grouped.index, grouped["mean"] - grouped["sem"],
                        grouped["mean"] + grouped["sem"], color=COLORS[group], alpha=0.18)
    ax.set_xlabel("Formal SRT trial")
    ax.set_ylabel("RT (ms)")
    ax.set_title("RT across formal trials (mean ± SEM)")
    ax.legend()
    _save(fig, out, "fig02_rt_curve.png")


def fig03_roc(predictions, summary, out):
    y = (predictions["group"] == "fatigue").astype(int).to_numpy()
    fig, ax = plt.subplots(figsize=(4.2, 4.0))
    for column, label, color in [("prob_logistic", "Logistic", "#4c72b0"),
                                 ("prob_random_forest", "Random forest", "#dd8452")]:
        fpr, tpr, _ = roc_curve(y, predictions[column].astype(float))
        ax.plot(fpr, tpr, color=color, label=f"{label} (AUC={auc(fpr, tpr):.3f})")
    ax.plot([0, 1], [0, 1], "--", color="gray", lw=1)
    ax.set_xlabel("False positive rate")
    ax.set_ylabel("True positive rate")
    ax.set_title("Group classification ROC")
    ax.legend(loc="lower right")
    _save(fig, out, "fig03_roc.png")


def fig04_correlation(features, out):
    corr = features[FEATURES].astype(float).corr().to_numpy()
    fig, ax = plt.subplots(figsize=(7.8, 6.6))
    im = ax.imshow(corr, cmap="RdBu_r", vmin=-1, vmax=1)
    ax.set_xticks(range(len(FEATURES)))
    ax.set_yticks(range(len(FEATURES)))
    ax.set_xticklabels(FEATURES, rotation=90, fontsize=6)
    ax.set_yticklabels(FEATURES, fontsize=6)
    ax.set_title("Feature correlation")
    fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04)
    _save(fig, out, "fig04_feature_correlation.png")


def fig05_pointing_scatter(clicks, out):
    subset = clicks[clicks["task"] == "pointing"]
    fig, ax = plt.subplots(figsize=(5.6, 5.0))
    for group in ["normal", "fatigue"]:
        part = subset[subset["group"] == group]
        ax.scatter(part["offset_x"], part["offset_y"], s=12, alpha=0.55,
                   color=COLORS[group], label=group)
        _ellipse(ax, part["offset_x"].to_numpy(), part["offset_y"].to_numpy(),
                 COLORS[group], f"{group} 2σ")
    ax.axhline(0, color="gray", lw=0.6)
    ax.axvline(0, color="gray", lw=0.6)
    ax.set_xlabel("Offset x (px)")
    ax.set_ylabel("Offset y (px)")
    ax.set_title("Pointing endpoints (formal)")
    ax.legend(fontsize=7)
    ax.set_aspect("equal", adjustable="datalim")
    _save(fig, out, "fig05_pointing_scatter.png")


def _gaussian_density(x, y, grid=72, bandwidth=5.0):
    gx = np.linspace(-35, 35, grid)
    gy = np.linspace(-35, 35, grid)
    X, Y = np.meshgrid(gx, gy)
    density = np.zeros_like(X)
    for xi, yi in zip(x, y):
        density += np.exp(-((X - xi) ** 2 + (Y - yi) ** 2) / (2 * bandwidth ** 2))
    return density, gx, gy


def fig06_pointing_kde(clicks, out):
    subset = clicks[clicks["task"] == "pointing"]
    fig, axes = plt.subplots(1, 2, figsize=(7.6, 3.4), sharex=True, sharey=True)
    for ax, group in zip(axes, ["normal", "fatigue"]):
        part = subset[subset["group"] == group]
        density, gx, gy = _gaussian_density(part["offset_x"].to_numpy(), part["offset_y"].to_numpy())
        ax.imshow(density, origin="lower", extent=[gx[0], gx[-1], gy[0], gy[-1]],
                  cmap="magma", aspect="auto")
        ax.axhline(0, color="white", lw=0.5, alpha=0.6)
        ax.axvline(0, color="white", lw=0.5, alpha=0.6)
        ax.set_title(f"{group} endpoint KDE")
        ax.set_xlabel("Offset x (px)")
    axes[0].set_ylabel("Offset y (px)")
    _save(fig, out, "fig06_pointing_kde.png")


def _aw(condition):
    A = W = None
    for part in str(condition).split("_"):
        try:
            if part.startswith("A"):
                A = float(part[1:])
            elif part.startswith("W"):
                W = float(part[1:])
        except ValueError:
            continue
    if A is None or W is None or A <= 0 or W <= 0:
        raise ValueError(f"无法解析 Fitts 条件名: {condition!r}（期望形如 A300_W40）")
    return A, W


def fig07_fitts(clicks, out):
    subset = clicks[(clicks["task"] == "fitts") & (clicks["hit"] == 1)].copy()
    subset = subset[subset["movement_time_ms"] >= 100]
    subset["id"] = subset["condition"].map(lambda c: np.log2(_aw(c)[0] / _aw(c)[1] + 1))
    subset["tp"] = subset["id"] / (subset["movement_time_ms"] / 1000.0)
    fig, ax = plt.subplots(figsize=(5.8, 3.8))
    ax.scatter(subset["id"], subset["movement_time_ms"], s=12, alpha=0.45, color="#4c72b0")
    if len(subset) >= 2:
        slope, intercept = np.polyfit(subset["id"], subset["movement_time_ms"], 1)
        xs = np.linspace(subset["id"].min(), subset["id"].max(), 50)
        ax.plot(xs, intercept + slope * xs, color="#c44e52", lw=1.5,
                label=f"MT = {intercept:.0f} + {slope:.0f}·ID")
        r = np.corrcoef(subset["id"], subset["movement_time_ms"])[0, 1]
        ax.set_title(f"Fitts MT–ID (R²={r**2:.2f}, TP={subset['tp'].mean():.2f} bit/s)")
    ax.set_xlabel("Index of difficulty (bits)")
    ax.set_ylabel("Movement time (ms)")
    ax.legend(fontsize=7)
    _save(fig, out, "fig07_fitts_mtid.png")


def fig08_trajectories(trajectories, meta, out):
    fig, axes = plt.subplots(1, 2, figsize=(7.6, 3.4), sharex=True, sharey=True)
    group_of = meta.set_index("subject_id")["group"].to_dict()
    for ax, task, title in zip(axes, ["pointing", "fitts"], ["Pointing", "Fitts"]):
        subset = trajectories[(trajectories["task"] == task) & (trajectories["is_practice"] == 0)]
        for group in ["normal", "fatigue"]:
            subjects = [s for s, g in group_of.items() if g == group]
            part = subset[subset["subject_id"].isin(subjects)]
            # 稳定排序：轨迹长度并列时按 (subject_id, trial_index) 决定，保证跨环境可复现
            lengths = part.groupby(["subject_id", "trial_index"]).size().sort_values(kind="stable")
            if lengths.empty:
                continue
            subject, trial = lengths.index[-1] if task == "fitts" else lengths.index[len(lengths) // 2]
            part = part[(part["subject_id"] == subject) & (part["trial_index"] == trial)]
            ax.plot(part["x"], part["y"], lw=1.4, color=COLORS[group], alpha=0.85, label=group)
            ax.scatter(part["x"].iloc[0], part["y"].iloc[0], marker="o", s=16, color=COLORS[group])
            ax.scatter(part["x"].iloc[-1], part["y"].iloc[-1], marker="x", s=24, color=COLORS[group])
        ax.set_title(f"{title} trajectory examples")
        ax.set_xlabel("x (px)")
        ax.legend(fontsize=7, loc="best")
    axes[0].set_ylabel("y (px)")
    _save(fig, out, "fig08_trajectories.png")


def _tracking_errors(trajectories, subject):
    cursor = trajectories[(trajectories["task"] == "tracking") & (trajectories["subject_id"] == subject)].sort_values("t_ms")
    target = trajectories[(trajectories["task"] == "tracking_target") & (trajectories["subject_id"] == subject)].sort_values("t_ms")
    if cursor.empty or target.empty:
        return None, None
    start = max(cursor["t_ms"].min(), target["t_ms"].min())
    end = min(cursor["t_ms"].max(), target["t_ms"].max())
    times = np.arange(start, end + 1, 20.0)
    errors = []
    for t in times:
        cx = np.interp(t, cursor["t_ms"], cursor["x"])
        cy = np.interp(t, cursor["t_ms"], cursor["y"])
        tx = np.interp(t, target["t_ms"], target["x"])
        ty = np.interp(t, target["t_ms"], target["y"])
        errors.append(float(np.hypot(cx - tx, cy - ty)))
    return times, np.asarray(errors)


def fig09_tracking_error(trajectories, meta, out):
    fig, ax = plt.subplots(figsize=(7.2, 3.2))
    for group in ["normal", "fatigue"]:
        subjects = meta.loc[meta["group"] == group, "subject_id"].tolist()
        series = []
        for subject in subjects:
            times, errors = _tracking_errors(trajectories, subject)
            if times is not None:
                series.append(pd.Series(errors, index=times))
        if not series:
            continue
        matrix = pd.concat(series, axis=1)
        mean = matrix.mean(axis=1).rolling(15, center=True, min_periods=5).mean()
        sem = (matrix.std(axis=1) / np.sqrt(matrix.shape[1])).rolling(15, center=True, min_periods=5).mean()
        ax.plot(mean.index, mean.values, color=COLORS[group], label=group, lw=1.5)
        ax.fill_between(mean.index, mean - sem, mean + sem, color=COLORS[group], alpha=0.18)
    ax.set_xlabel("Time (ms)")
    ax.set_ylabel("Distance error (px)")
    ax.set_title("Tracking error over time (300 ms moving average ± SEM)")
    ax.legend()
    _save(fig, out, "fig09_tracking_error.png")


def fig10_radar(features, out):
    dims = ["rt_median", "rt_cv", "commission_rate", "hit_rate", "path_efficiency", "tracking_in_target"]
    labels = ["RT median", "RT CV", "Commission", "Hit rate", "Path efficiency", "In-target"]
    negative = {"rt_median", "rt_cv", "commission_rate"}
    norm = pd.DataFrame(index=features.index)
    for dim in dims:
        values = features[dim].astype(float)
        span = values.max() - values.min()
        scaled = (values - values.min()) / span if span > 0 else pd.Series(0.5, index=values.index)
        norm[dim] = 1 - scaled if dim in negative else scaled
    angles = np.linspace(0, 2 * np.pi, len(dims), endpoint=False).tolist()
    angles += angles[:1]
    fig, ax = plt.subplots(figsize=(4.8, 4.4), subplot_kw={"polar": True})
    for group in ["normal", "fatigue"]:
        values = norm[features["group"] == group].mean().tolist()
        values += values[:1]
        ax.plot(angles, values, color=COLORS[group], lw=1.6, label=group)
        ax.fill(angles, values, color=COLORS[group], alpha=0.15)
    ax.set_xticks(angles[:-1])
    ax.set_xticklabels(labels, fontsize=7)
    ax.set_ylim(0, 1)
    ax.set_title("Relative profile (sample-normalized)", pad=14)
    ax.legend(loc="upper right", bbox_to_anchor=(1.25, 1.1), fontsize=7)
    _save(fig, out, "fig10_radar.png")


def make_all(data, features, summary, out_dir):
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    _style()
    meta = data["meta"].copy()
    meta["group"] = features.set_index("subject_id").loc[meta["subject_id"], "group"].to_numpy()
    trials = data["formal_valid"].merge(meta[["subject_id", "group"]], on="subject_id", how="left")
    clicks = data["formal_clicks"].merge(meta[["subject_id", "group"]], on="subject_id", how="left")
    predictions = pd.read_csv(Path(out_dir).parent / "results" / "model_predictions.csv")
    fig01_rt_boxplot(trials, out_dir)
    fig02_rt_curve(trials, out_dir)
    fig03_roc(predictions, summary, out_dir)
    fig04_correlation(features, out_dir)
    fig05_pointing_scatter(clicks, out_dir)
    fig06_pointing_kde(clicks, out_dir)
    fig07_fitts(clicks, out_dir)
    fig08_trajectories(data["trajectories"], meta, out_dir)
    fig09_tracking_error(data["trajectories"], meta, out_dir)
    fig10_radar(features, out_dir)
    print(f"figures written to {out_dir}")
