"""Build one feature row per subject from the four tables."""

from __future__ import annotations

import numpy as np
import pandas as pd

FEATURES = [
    "n_valid", "rt_median", "rt_mean", "rt_sd", "rt_cv",
    "omission_rate", "commission_rate", "fatigue_slope", "practice_slope",
    "hit_rate", "bias_mag", "bias_angle_deg", "radial_rms",
    "fitts_tp", "fitts_r2",
    "path_efficiency", "peak_velocity", "reversals", "jerk_rms",
    "tracking_in_target", "tracking_lag_ms",
]


def _slope(x, y):
    x_values = np.asarray(x, dtype=float)
    y_values = np.asarray(y, dtype=float)
    mask = np.isfinite(x_values) & np.isfinite(y_values)
    if int(mask.sum()) < 2:
        return 0.0
    return float(np.polyfit(x_values[mask], y_values[mask], 1)[0])


def _fitts_stats(frame):
    valid = frame[(frame["hit"] == 1) & (frame["movement_time_ms"] >= 100)].copy()
    if valid.empty:
        return np.nan, np.nan, 0
    ids = np.log2(valid["condition"].map(lambda c: _condition_aw(c)[0] / _condition_aw(c)[1] + 1))
    mt = valid["movement_time_ms"].astype(float)
    tp = float(np.mean(ids / (mt / 1000.0)))
    if len(valid) >= 2 and np.std(ids) > 0:
        slope, intercept = np.polyfit(ids, mt, 1)
        predicted = intercept + slope * ids
        ss_res = float(np.sum((mt - predicted) ** 2))
        ss_tot = float(np.sum((mt - mt.mean()) ** 2))
        r2 = 1.0 - ss_res / ss_tot if ss_tot > 0 else np.nan
    else:
        r2 = np.nan
    return tp, float(r2), len(valid)


def _condition_aw(condition):
    A = None
    W = None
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


def _trajectory_metrics(trajectories):
    efficiencies = []
    peaks = []
    reversals = []
    jerks = []
    for (_, _, _), group in trajectories.groupby(["subject_id", "task", "trial_index"]):
        group = group.sort_values("sample_index")
        if len(group) < 4:
            continue
        t = group["t_ms"].to_numpy(dtype=float) / 1000.0
        x = group["x"].to_numpy(dtype=float)
        y = group["y"].to_numpy(dtype=float)
        dt = np.diff(t)
        if np.any(dt <= 0):
            continue
        dist = np.hypot(np.diff(x), np.diff(y))
        path = float(np.sum(dist))
        straight = float(np.hypot(x[-1] - x[0], y[-1] - y[0]))
        if path > 0:
            efficiencies.append(straight / path)
        speeds = dist / dt
        if speeds.size:
            peaks.append(float(np.max(speeds)))
        vx = np.gradient(x, t)
        vy = np.gradient(y, t)
        if len(vx) > 2:
            cosang = (vx[1:] * vx[:-1] + vy[1:] * vy[:-1]) / (
                np.hypot(vx[1:], vy[1:]) * np.hypot(vx[:-1], vy[:-1]) + 1e-9
            )
            reversals.append(int(np.sum(cosang < 0)))
        ax = np.gradient(vx, t)
        ay = np.gradient(vy, t)
        jx = np.gradient(ax, t)
        jy = np.gradient(ay, t)
        jmag = np.hypot(jx, jy)
        duration = float(t[-1] - t[0])
        displacement = max(1.0, straight)
        if len(jmag) and duration > 0:
            jerks.append(float(np.sqrt(np.mean(jmag ** 2)) * duration ** 3 / displacement ** 2))
    return {
        "path_efficiency": float(np.mean(efficiencies)) if efficiencies else np.nan,
        "peak_velocity": float(np.mean(peaks)) if peaks else np.nan,
        "reversals": float(np.mean(reversals)) if reversals else np.nan,
        "jerk_rms": float(np.mean(jerks)) if jerks else np.nan,
    }


def _interp(frame, t, key):
    if frame.empty:
        return None
    ts = frame["t_ms"].to_numpy(dtype=float)
    vals = frame[key].to_numpy(dtype=float)
    if t <= ts[0]:
        return float(vals[0])
    if t >= ts[-1]:
        return float(vals[-1])
    return float(np.interp(t, ts, vals))


def _tracking_metrics(trajectories):
    cursor = trajectories[trajectories["task"] == "tracking"].sort_values("t_ms")
    target = trajectories[trajectories["task"] == "tracking_target"].sort_values("t_ms")
    if cursor.empty or target.empty:
        return np.nan, np.nan
    start = max(cursor["t_ms"].min(), target["t_ms"].min())
    end = min(cursor["t_ms"].max(), target["t_ms"].max())
    times = np.arange(start, end + 1, 10.0)
    errors = []
    cx = []
    tx = []
    for t in times:
        c_x = _interp(cursor, t, "x")
        c_y = _interp(cursor, t, "y")
        t_x = _interp(target, t, "x")
        t_y = _interp(target, t, "y")
        if None in (c_x, c_y, t_x, t_y):
            continue
        errors.append(float(np.hypot(c_x - t_x, c_y - t_y)))
        cx.append(c_x)
        tx.append(t_x)
    if not errors:
        return np.nan, np.nan
    in_target = float(np.mean(np.array(errors) <= 40.0))
    c = np.asarray(cx)
    t = np.asarray(tx)
    c = c - c.mean()
    t = t - t.mean()
    best_lag = 0
    best = -np.inf
    max_shift = min(50, len(c) - 1)
    for shift in range(-max_shift, max_shift + 1):
        if shift < 0:
            value = float(np.mean(c[:shift] * t[-shift:]))
        elif shift > 0:
            value = float(np.mean(c[shift:] * t[:-shift]))
        else:
            value = float(np.mean(c * t))
        if value > best:
            best = value
            best_lag = shift * 10
    return in_target, float(best_lag)


def build(data):
    meta = data["meta"].copy()
    formal = data["formal_valid"]
    practice = data["practice"]
    clicks = data["formal_clicks"]
    trajectories = data["trajectories"]
    tracks = trajectories[trajectories["is_practice"] == 0]
    rows = []

    for _, session in meta.iterrows():
        subject = session["subject_id"]
        group = "fatigue" if (float(session["kss"]) >= 7 or float(session["sleep_hours"]) < 6.5) else "normal"
        srt = formal[(formal["subject_id"] == subject) & (formal["task"] == "srt")].sort_values("trial_index")
        srt_practice = practice[(practice["subject_id"] == subject) & (practice["task"] == "srt")].sort_values("trial_index")
        gng = formal[(formal["subject_id"] == subject) & (formal["task"] == "gonogo")]
        pointing = clicks[(clicks["subject_id"] == subject) & (clicks["task"] == "pointing")]
        fitts = clicks[(clicks["subject_id"] == subject) & (clicks["task"] == "fitts")]
        own_traj = tracks[(tracks["subject_id"] == subject) & tracks["task"].isin(["pointing", "fitts"])]
        own_tracking = tracks[tracks["subject_id"] == subject]

        rt = srt["rt_ms"].dropna().astype(float)
        n_valid = len(rt)
        rt_median = float(rt.median()) if n_valid else np.nan
        rt_mean = float(rt.mean()) if n_valid else np.nan
        rt_sd = float(rt.std(ddof=1)) if n_valid > 1 else np.nan
        rt_cv = float(rt_sd / rt_mean) if n_valid > 1 and rt_mean > 0 else np.nan
        go = gng[gng["stimulus_type"] == "go"]
        nogo = gng[gng["stimulus_type"] == "nogo"]
        omission = float(go["miss"].sum() / len(go)) if len(go) else np.nan
        commission = float(((nogo["rt_ms"].notna()) & (nogo["correct"] == 0)).sum() / len(nogo)) if len(nogo) else np.nan
        fatigue_slope = _slope(srt["trial_index"], srt["rt_ms"]) if len(srt) >= 2 else 0.0
        practice_slope = _slope(srt_practice["trial_index"], srt_practice["rt_ms"]) if len(srt_practice) >= 2 else 0.0

        pt = pointing
        if len(pt):
            hit_rate = float(pt["hit"].mean())
            bias_x = float(pt["offset_x"].mean())
            bias_y = float(pt["offset_y"].mean())
            bias_mag = float(np.hypot(bias_x, bias_y))
            bias_angle = float((np.degrees(np.arctan2(bias_y, bias_x)) + 360) % 360)
            radial = float(np.sqrt(np.mean((pt["offset_x"] - bias_x) ** 2 + (pt["offset_y"] - bias_y) ** 2)))
        else:
            hit_rate = bias_mag = bias_angle = radial = np.nan

        tp, r2, _ = _fitts_stats(fitts)
        tm = _trajectory_metrics(own_traj)
        tin, lag = _tracking_metrics(own_tracking)

        row = {
            "subject_id": subject,
            "group": group,
            "kss": float(session["kss"]),
            "sleep_hours": float(session["sleep_hours"]),
            "n_valid": n_valid,
            "rt_median": rt_median,
            "rt_mean": rt_mean,
            "rt_sd": rt_sd,
            "rt_cv": rt_cv,
            "omission_rate": omission,
            "commission_rate": commission,
            "fatigue_slope": fatigue_slope,
            "practice_slope": practice_slope,
            "hit_rate": hit_rate,
            "bias_mag": bias_mag,
            "bias_angle_deg": bias_angle,
            "radial_rms": radial,
            "fitts_tp": tp,
            "fitts_r2": r2,
            "path_efficiency": tm["path_efficiency"],
            "peak_velocity": tm["peak_velocity"],
            "reversals": tm["reversals"],
            "jerk_rms": tm["jerk_rms"],
            "tracking_in_target": tin,
            "tracking_lag_ms": lag,
        }
        rows.append(row)

    frame = pd.DataFrame(rows)
    print(f"features: {len(frame)} subjects x {len(FEATURES)} features")
    print(frame.groupby("group").size().to_string())
    return frame
