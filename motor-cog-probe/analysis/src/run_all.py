"""Run preprocessing, feature extraction, modeling and all ten figures."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "analysis" / "src"))

import preprocess
import features
import model
import plots


def main():
    data_dir = ROOT / "data"
    results_dir = ROOT / "analysis" / "results"
    figures_dir = ROOT / "analysis" / "figures"
    results_dir.mkdir(parents=True, exist_ok=True)
    data = preprocess.load(data_dir)
    frame = features.build(data)
    frame.to_csv(results_dir / "features.csv", index=False, encoding="utf-8")
    summary, frame = model.train(frame, results_dir)
    plots.make_all(data, frame, summary, figures_dir)
    print("DONE")
    print(f"features: {results_dir / 'features.csv'}")
    print(f"summary: {results_dir / 'model_summary.json'}")
    print(f"figures: {figures_dir}")


if __name__ == "__main__":
    main()
