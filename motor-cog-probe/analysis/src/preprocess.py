"""Load and validate the four CSV tables; drop practice and RT < 100 ms."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

NUMERIC_TRIAL = ["trial_index", "is_practice", "delay_ms", "rt_ms", "correct", "premature", "miss"]
NUMERIC_CLICK = ["trial_index", "target_x", "target_y", "target_r", "click_x", "click_y",
                 "offset_x", "offset_y", "hit", "rt_ms", "movement_time_ms", "path_length_px"]
NUMERIC_TRAJ = ["trial_index", "sample_index", "t_ms", "x", "y"]


def _read(path):
    frame = pd.read_csv(path, keep_default_na=False, dtype=str)
    for column in frame.columns:
        frame[column] = frame[column].replace("", np.nan)
    return frame


def load(data_dir):
    data_dir = Path(data_dir)
    meta = _read(data_dir / "session_meta.csv")
    trials = _read(data_dir / "trials.csv")
    clicks = _read(data_dir / "clicks.csv")
    trajectories = _read(data_dir / "trajectories.csv")

    for column in NUMERIC_TRIAL:
        if column in trials:
            trials[column] = pd.to_numeric(trials[column], errors="coerce")
    for column in NUMERIC_CLICK:
        if column in clicks:
            clicks[column] = pd.to_numeric(clicks[column], errors="coerce")
    for column in NUMERIC_TRAJ:
        if column in trajectories:
            trajectories[column] = pd.to_numeric(trajectories[column], errors="coerce")

    # subject/session consistency
    meta_keys = set(zip(meta["subject_id"], meta["session_id"]))
    for name, frame in (("trials", trials), ("clicks", clicks), ("trajectories", trajectories)):
        keys = set(zip(frame["subject_id"], frame["session_id"]))
        bad = keys - meta_keys
        if bad:
            raise ValueError(f"{name} contains subject/session not in session_meta: {sorted(bad)[:3]}")
    if meta["subject_id"].duplicated().any():
        raise ValueError("session_meta must contain one row per subject")

    practice = trials[trials["is_practice"] == 1]
    formal = trials[trials["is_practice"] == 0].copy()
    invalid_rt = formal["rt_ms"].notna() & (formal["rt_ms"] < 100)
    formal_valid = formal[~invalid_rt].copy()

    # attach practice flag to click rows
    trial_flags = trials[["subject_id", "task", "trial_index", "is_practice"]].copy()
    clicks = clicks.merge(trial_flags, on=["subject_id", "task", "trial_index"], how="left")
    clicks["is_practice"] = pd.to_numeric(clicks["is_practice"], errors="coerce")
    formal_clicks = clicks[clicks["is_practice"] == 0].copy()
    formal_clicks = formal_clicks[formal_clicks["rt_ms"].isna() | (formal_clicks["rt_ms"] >= 100)].copy()

    # attach practice flag to trajectories where possible
    trajectories = trajectories.merge(trial_flags, on=["subject_id", "task", "trial_index"], how="left")
    # tracking_target rows have no trial row; they always belong to the one formal tracking trial
    trajectories.loc[trajectories["task"] == "tracking_target", "is_practice"] = 0

    print(f"subjects={meta['subject_id'].nunique()} trials={len(trials)} clicks={len(clicks)} trajectories={len(trajectories)}")
    print(f"dropped practice: trials={len(practice)}; formal clicks={len(formal_clicks)}")
    print(f"dropped rt<100: trials={int(invalid_rt.sum())}")
    print(f"formal valid trials={len(formal_valid)}")
    return {
        "meta": meta,
        "trials": trials,
        "practice": practice,
        "formal": formal,
        "formal_valid": formal_valid,
        "clicks": clicks,
        "formal_clicks": formal_clicks,
        "trajectories": trajectories,
    }
