"""Group classification with LOO/5-fold, permutation and bootstrap.

Positive class = fatigue. Fixed random_state = 42.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix, f1_score, roc_auc_score, roc_curve
from sklearn.model_selection import LeaveOneOut, StratifiedKFold, cross_val_predict
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from features import FEATURES

RANDOM_STATE = 42


def _pipeline():
    return Pipeline([
        ("scale", StandardScaler()),
        ("clf", LogisticRegression(
            C=1.0, class_weight="balanced",
            solver="liblinear", max_iter=5000, random_state=RANDOM_STATE
        )),
    ])


def _rf():
    return RandomForestClassifier(
        n_estimators=300, max_depth=4, min_samples_leaf=2,
        class_weight="balanced", random_state=RANDOM_STATE, n_jobs=-1
    )


def _splits(y, n):
    if n < 25:
        return LeaveOneOut(), "leave-one-out"
    return StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE), "stratified-5-fold"


def _metrics(y, prob, threshold=0.5):
    pred = (prob >= threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y, pred, labels=[0, 1]).ravel()
    sensitivity = tp / (tp + fn) if (tp + fn) else float("nan")
    specificity = tn / (tn + fp) if (tn + fp) else float("nan")
    return {
        "auc": float(roc_auc_score(y, prob)),
        "sensitivity": float(sensitivity),
        "specificity": float(specificity),
        "f1": float(f1_score(y, pred, zero_division=0)),
        "confusion": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
    }


def _cohen_d(frame, feature, y):
    a = frame.loc[y == 1, feature].dropna().to_numpy(dtype=float)
    b = frame.loc[y == 0, feature].dropna().to_numpy(dtype=float)
    if len(a) < 2 or len(b) < 2:
        return float("nan")
    pooled = np.sqrt(((len(a) - 1) * a.var(ddof=1) + (len(b) - 1) * b.var(ddof=1)) / (len(a) + len(b) - 2))
    return float((a.mean() - b.mean()) / pooled) if pooled > 0 else float("nan")


def train(features, out_dir):
    out_dir = Path(out_dir)
    frame = features.copy()
    y = (frame["group"] == "fatigue").astype(int).to_numpy()
    x = frame[FEATURES].astype(float).to_numpy()
    n = len(frame)
    if len(np.unique(y)) < 2:
        raise ValueError("训练数据只包含一个分组，无法计算 AUC；请检查 kss/sleep_hours 分组规则。")
    cv, cv_name = _splits(y, n)

    logistic_prob = cross_val_predict(_pipeline(), x, y, cv=cv, method="predict_proba")[:, 1]
    rf_prob = cross_val_predict(_rf(), x, y, cv=cv, method="predict_proba")[:, 1]
    logistic = _metrics(y, logistic_prob)
    rf = _metrics(y, rf_prob)
    fpr, tpr, _ = roc_curve(y, logistic_prob)

    # permutation p-value for the logistic AUC
    rng = np.random.default_rng(RANDOM_STATE)
    n_perm = 200
    perm_aucs = []
    for _ in range(n_perm):
        shuffled = rng.permutation(y)
        prob = cross_val_predict(_pipeline(), x, shuffled, cv=cv, method="predict_proba")[:, 1]
        perm_aucs.append(roc_auc_score(shuffled, prob))
    p_value = float((1 + np.sum(np.asarray(perm_aucs) >= logistic["auc"])) / (1 + n_perm))

    # bootstrap 95% CI for the LOO AUC
    n_boot = 1000
    boot_aucs = []
    for _ in range(n_boot):
        idx = rng.integers(0, n, n)
        if len(np.unique(y[idx])) < 2:
            continue
        boot_aucs.append(roc_auc_score(y[idx], logistic_prob[idx]))
    ci_low, ci_high = np.percentile(boot_aucs, [2.5, 97.5]) if boot_aucs else (np.nan, np.nan)

    cohen = {feature: _cohen_d(frame, feature, y) for feature in FEATURES}
    importance = dict(zip(FEATURES, _rf().fit(x, y).feature_importances_))
    summary = {
        "n_subjects": int(n),
        "n_fatigue": int(y.sum()),
        "n_normal": int((1 - y).sum()),
        "cv": cv_name,
        "random_state": RANDOM_STATE,
        "features": FEATURES,
        "logistic": logistic,
        "random_forest": rf,
        "permutation": {"n": n_perm, "p_value": p_value, "null_auc_mean": float(np.mean(perm_aucs))},
        "bootstrap": {"n": n_boot, "auc_ci95": [float(ci_low), float(ci_high)]},
        "cohen_d": cohen,
        "rf_importance": importance,
        "roc": {"fpr": fpr.tolist(), "tpr": tpr.tolist()},
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "model_summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    pd.DataFrame({
        "subject_id": frame["subject_id"],
        "group": frame["group"],
        "prob_logistic": logistic_prob,
        "prob_random_forest": rf_prob,
    }).to_csv(out_dir / "model_predictions.csv", index=False, encoding="utf-8")
    pd.DataFrame({
        "feature": FEATURES,
        "cohen_d": [cohen[f] for f in FEATURES],
        "rf_importance": [importance[f] for f in FEATURES],
    }).sort_values("cohen_d", key=lambda s: s.abs(), ascending=False).to_csv(
        out_dir / "feature_importance.csv", index=False, encoding="utf-8"
    )
    print(f"model: {cv_name}, n={n}, logistic AUC={logistic['auc']:.3f}, RF AUC={rf['auc']:.3f}")
    print(f"permutation p={p_value:.4f}, bootstrap AUC CI=({ci_low:.3f}, {ci_high:.3f})")
    return summary, frame
