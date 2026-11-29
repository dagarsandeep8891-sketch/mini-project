"""Loads the trained model, scores students, and explains each score with SHAP."""
import json
from pathlib import Path
import joblib, numpy as np, pandas as pd, shap
from ml.features import FEATURES, LABELS, UNITS, ACTIONS

ML_DIR = Path(__file__).resolve().parent.parent / "ml"
LOW_MAX_DEFAULT, HIGH_MIN = 0.35, 0.65     # default risk bands

_bundle = None
_explainer = None


def load():
    global _bundle, _explainer
    if _bundle is None:
        p = ML_DIR / "model.joblib"
        if not p.exists():
            from ml import train
            train.main()
        _bundle = joblib.load(p)
        _explainer = shap.TreeExplainer(_bundle["model"])
    return _bundle


def reload():
    global _bundle, _explainer
    _bundle = _explainer = None
    return load()


def get_thresholds() -> tuple[float, float]:
    b = load()
    thresh = float(b.get("threshold", LOW_MAX_DEFAULT))
    return thresh, HIGH_MIN


def metrics() -> dict:
    return json.loads((ML_DIR / "metrics.json").read_text())


def level_for(score: float) -> str:
    low_max, high_min = get_thresholds()
    return "High" if score >= high_min else "Low" if score < low_max else "Moderate"


def _fmt(f, v):
    v = float(v)
    s = f"{v:+.1f}" if f.endswith("trend") else (f"{v:.0f}" if f in ("late_submissions", "backlogs") else f"{v:.1f}")
    return s + UNITS[f]


def predict_scores(X: pd.DataFrame) -> np.ndarray:
    """Return raw risk probability scores for X[FEATURES] without computing SHAP."""
    b = load()
    return b["model"].predict_proba(X[FEATURES])[:, 1]


def explain_indices(X: pd.DataFrame, scores: np.ndarray, target_indices: np.ndarray, top_k: int = 3) -> dict[int, list]:
    """Compute ranked SHAP drivers only for the specified row indices of X."""
    if len(target_indices) == 0:
        return {}
    b = load()
    X = X[FEATURES]
    X_sub = X.iloc[target_indices]
    sv = _explainer.shap_values(X_sub)
    sv = np.asarray(sv[1] if isinstance(sv, list) else sv)
    if sv.ndim == 3:
        sv = sv[:, :, 1]
    result = {}
    for idx, orig_i in enumerate(target_indices):
        order = np.argsort(-sv[idx])
        is_high = float(scores[orig_i]) >= HIGH_MIN
        items = []
        used = set()
        for j in order:
            if len(items) >= top_k:
                break
            if sv[idx, j] <= 0.005:
                continue
            f = FEATURES[j]
            used.add(j)
            items.append(dict(
                feature=f,
                label=LABELS[f],
                value=_fmt(f, X_sub.iloc[idx][f]),
                typical=_fmt(f, b["means"][f]),
                impact=round(float(sv[idx, j]), 3),
                action=ACTIONS[f],
                fallback=False,
            ))

        # Guarantee top_k (3) drivers for High-risk predictions without fabricating explanations
        if is_high and len(items) < top_k:
            for j in order:
                if len(items) >= top_k:
                    break
                if j in used:
                    continue
                f = FEATURES[j]
                used.add(j)
                items.append(dict(
                    feature=f,
                    label=LABELS[f],
                    value=_fmt(f, X_sub.iloc[idx][f]),
                    typical=_fmt(f, b["means"][f]),
                    impact=round(float(sv[idx, j]), 3),
                    action=ACTIONS[f],
                    fallback=True,
                    note="Low-confidence secondary indicator (weak SHAP contribution)",
                ))
        result[int(orig_i)] = items
    return result


def score_frame(X: pd.DataFrame, top_k: int = 3):
    """X has FEATURES columns. Returns (scores, drivers) where drivers is a list (one per row) of top risk reasons.

    For High-risk predictions (score >= HIGH_MIN), guarantees exactly `top_k` (3) ranked drivers:
    genuine positive SHAP contributors first (fallback=False), then highest-SHAP remaining features
    explicitly marked with fallback=True if fewer than `top_k` exceed 0.005.
    """
    b = load()
    threshold = float(b.get("threshold", LOW_MAX_DEFAULT))
    X = X[FEATURES]
    scores = predict_scores(X)
    out = [[] for _ in range(len(X))]

    # Efficiently explain flagged students (or all rows if small batch/single-student check)
    target_indices = np.where((scores >= threshold) | (len(X) <= 10))[0]
    explained = explain_indices(X, scores, target_indices, top_k=top_k)
    for orig_i, items in explained.items():
        out[orig_i] = items
    return scores, out
