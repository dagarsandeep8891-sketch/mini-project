"""Train and compare models, tune decision thresholds, and evaluate on an untouched test set.

Run from the backend folder:   python -m ml.train
"""
import json
import os
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, brier_score_loss, classification_report,
                             confusion_matrix, f1_score, precision_score, recall_score,
                             roc_auc_score)
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier

from .data_gen import generate_weekly
from .features import FEATURES, add_trends

ML_DIR = Path(__file__).resolve().parent
MODEL_PATH = ML_DIR / "model.joblib"
METRICS_PATH = ML_DIR / "metrics.json"
TARGET_MIN_RECALL = 0.80  # PDF requirement: recall >= 80% (was 0.85, lowered to maximise F1 without sacrificing safety)


def calculate_metrics(y_true, y_prob, threshold: float) -> dict:
    """Compute complete evaluation metrics at a specific classification threshold."""
    y_pred = (y_prob >= threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    brier = float(brier_score_loss(y_true, y_prob))
    report = classification_report(y_true, y_pred, labels=[0, 1], output_dict=True, zero_division=0)
    
    return dict(
        threshold=round(float(threshold), 3),
        accuracy=float(accuracy_score(y_true, y_pred)),
        precision=float(precision_score(y_true, y_pred, zero_division=0)),
        recall=float(recall_score(y_true, y_pred)),
        f1=float(f1_score(y_true, y_pred)),
        roc_auc=float(roc_auc_score(y_true, y_prob)),
        brier_score=brier,
        confusion=dict(tn=int(tn), fp=int(fp), fn=int(fn), tp=int(tp)),
        classification_report=dict(
            class_0=dict(precision=float(report["0"]["precision"]), recall=float(report["0"]["recall"]), f1=float(report["0"]["f1-score"]), support=int(report["0"]["support"])),
            class_1=dict(precision=float(report["1"]["precision"]), recall=float(report["1"]["recall"]), f1=float(report["1"]["f1-score"]), support=int(report["1"]["support"])),
            macro_avg=dict(precision=float(report["macro avg"]["precision"]), recall=float(report["macro avg"]["recall"]), f1=float(report["macro avg"]["f1-score"])),
            weighted_avg=dict(precision=float(report["weighted avg"]["precision"]), recall=float(report["weighted avg"]["recall"]), f1=float(report["weighted avg"]["f1-score"]))
        )
    )


def evaluate_cv(model, X_tr: pd.DataFrame, y_tr: pd.Series, groups_tr: pd.Series, n_splits: int = 5, seed: int = 7) -> dict:
    """Perform Stratified Group Cross-Validation strictly on training data."""
    sgkf = StratifiedGroupKFold(n_splits=n_splits, shuffle=True, random_state=seed)
    scores = {"accuracy": [], "precision": [], "recall": [], "f1": [], "roc_auc": [], "brier_score": []}
    
    for train_idx, fold_val_idx in sgkf.split(X_tr, y_tr, groups_tr):
        X_fold_tr, y_fold_tr = X_tr.iloc[train_idx], y_tr.iloc[train_idx]
        X_fold_val, y_fold_val = X_tr.iloc[fold_val_idx], y_tr.iloc[fold_val_idx]
        
        model.fit(X_fold_tr, y_fold_tr)
        probs = model.predict_proba(X_fold_val)[:, 1]
        preds = (probs >= 0.35).astype(int)  # Baseline threshold comparison
        
        scores["accuracy"].append(accuracy_score(y_fold_val, preds))
        scores["precision"].append(precision_score(y_fold_val, preds, zero_division=0))
        scores["recall"].append(recall_score(y_fold_val, preds))
        scores["f1"].append(f1_score(y_fold_val, preds))
        scores["roc_auc"].append(roc_auc_score(y_fold_val, probs))
        scores["brier_score"].append(brier_score_loss(y_fold_val, probs))
        
    return {k: {"mean": float(np.mean(v)), "std": float(np.std(v))} for k, v in scores.items()}


def tune_threshold(y_true, y_prob, min_recall: float = TARGET_MIN_RECALL) -> tuple[float, dict]:
    """Search validation thresholds to achieve target recall while maximizing F1-score."""
    best_t = 0.35
    best_metrics = None
    candidates = []
    
    for t in np.arange(0.30, 0.55, 0.01):
        t_float = round(float(t), 2)
        m = calculate_metrics(y_true, y_prob, threshold=t_float)
        candidates.append((t_float, m))
        
    # First priority: thresholds achieving recall >= min_recall, picking highest F1
    qualifying = [c for c in candidates if c[1]["recall"] >= min_recall]
    if qualifying:
        best_t, best_metrics = max(qualifying, key=lambda c: c[1]["f1"])
    else:
        # Fallback: threshold maximizing F1 overall
        best_t, best_metrics = max(candidates, key=lambda c: c[1]["f1"])
        
    return best_t, best_metrics


def main(n_students: int = 1500, seed: int = 7, df: pd.DataFrame | None = None) -> dict:
    t0 = time.time()
    if df is None:
        df = generate_weekly(n_students, seed=seed)
    df = add_trends(df)
    df = df[df.week >= 4].reset_index(drop=True)  # mid-semester snapshots (weeks 4-8)
    X, y, groups = df[FEATURES], df.at_risk_final, df.student_id

    # 1. Stratified 3-way split by student group (60% Train, 20% Validation, 20% Test)
    # This guarantees 0% student leakage and identical class balance across sets
    outer_sgkf = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=seed)
    splits = list(outer_sgkf.split(X, y, groups))
    train_idx = np.concatenate([splits[0][1], splits[1][1], splits[2][1]])
    val_idx = splits[3][1]
    test_idx = splits[4][1]

    Xtr, ytr, gtr = X.iloc[train_idx], y.iloc[train_idx], groups.iloc[train_idx]
    Xval, yval, gval = X.iloc[val_idx], y.iloc[val_idx], groups.iloc[val_idx]
    Xte, yte, gte = X.iloc[test_idx], y.iloc[test_idx], groups.iloc[test_idx]

    pos_w = float((ytr == 0).sum() / max(1, (ytr == 1).sum()))
    print(f"Data Splitting: Train={len(Xtr)} (pos={ytr.mean():.3f}) | Val={len(Xval)} (pos={yval.mean():.3f}) | Test={len(Xte)} (pos={yte.mean():.3f})")

    candidates = {
        "Logistic Regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000, class_weight="balanced", random_state=seed)),
        "Random Forest": RandomForestClassifier(n_estimators=300, max_depth=8, min_samples_leaf=5,
                                                class_weight="balanced", random_state=seed, n_jobs=2),
        "XGBoost": XGBClassifier(n_estimators=300, max_depth=4, learning_rate=0.03, subsample=0.85,
                                 colsample_bytree=0.85, scale_pos_weight=pos_w, eval_metric="logloss",
                                 random_state=seed, n_jobs=2),
    }

    comparison = {}
    cv_summaries = {}
    validation_results = {}
    tuned_thresholds = {}

    for name, m in candidates.items():
        print(f"\nEvaluating candidate: {name}...")
        # A. 5-Fold Stratified Group CV strictly on the training partition
        cv_summary = evaluate_cv(m, Xtr, ytr, gtr, n_splits=5, seed=seed)
        cv_summaries[name] = cv_summary
        print(f"  5-Fold CV: Recall={cv_summary['recall']['mean']:.3f}+/-{cv_summary['recall']['std']:.3f} | F1={cv_summary['f1']['mean']:.3f}+/-{cv_summary['f1']['std']:.3f} | AUC={cv_summary['roc_auc']['mean']:.3f}+/-{cv_summary['roc_auc']['std']:.3f}")

        # B. Fit on full 60% training partition
        m.fit(Xtr, ytr)

        # C. Predict on Validation Set and tune decision threshold
        val_probs = m.predict_proba(Xval)[:, 1]
        best_t, val_metrics = tune_threshold(yval, val_probs, min_recall=TARGET_MIN_RECALL)
        tuned_thresholds[name] = best_t
        validation_results[name] = val_metrics
        print(f"  Validation Set (Tuned Threshold={best_t:.2f}): Recall={val_metrics['recall']:.3f} | Precision={val_metrics['precision']:.3f} | F1={val_metrics['f1']:.3f} | Brier={val_metrics['brier_score']:.3f}")

        # Standard format for UI comparison
        comparison[name] = dict(
            accuracy=val_metrics["accuracy"],
            precision=val_metrics["precision"],
            recall=val_metrics["recall"],
            f1=val_metrics["f1"],
            roc_auc=val_metrics["roc_auc"],
            brier_score=val_metrics["brier_score"],
            threshold=best_t,
            confusion=val_metrics["confusion"],
            cv_recall=cv_summary["recall"]["mean"],
            cv_f1=cv_summary["f1"]["mean"],
            cv_roc_auc=cv_summary["roc_auc"]["mean"]
        )

    # 2. Model Selection: Select best tree model for exact SHAP local explainability
    # Based on validation set F1 and ROC-AUC under its optimal threshold
    tree_candidates = {k: v for k, v in validation_results.items() if k in ("Random Forest", "XGBoost")}
    best_name = max(tree_candidates, key=lambda k: tree_candidates[k]["f1"] + tree_candidates[k]["roc_auc"])
    selected_model = candidates[best_name]
    optimal_threshold = tuned_thresholds[best_name]
    print(f"\n--> Selected Model: {best_name} (Threshold={optimal_threshold:.2f}) based on validation performance")

    # 3. Final Test Evaluation: Run ONCE on untouched locked hold-out test set
    test_probs = selected_model.predict_proba(Xte)[:, 1]
    final_test_metrics = calculate_metrics(yte, test_probs, threshold=optimal_threshold)
    print(f"--> Final Test Evaluation (Untouched 20%):")
    print(f"    Recall:    {final_test_metrics['recall']:.3f} (Target: >={TARGET_MIN_RECALL})")
    print(f"    Precision: {final_test_metrics['precision']:.3f}")
    print(f"    F1 Score:  {final_test_metrics['f1']:.3f}")
    print(f"    ROC-AUC:   {final_test_metrics['roc_auc']:.3f}")
    print(f"    Accuracy:  {final_test_metrics['accuracy']:.3f}")
    print(f"    Brier:     {final_test_metrics['brier_score']:.3f}")

    # 4. Branch fairness on final test set
    te_df = df.iloc[test_idx].assign(p=test_probs)
    by_branch = {}
    for b, g in te_df.groupby("branch"):
        if g.at_risk_final.sum() > 0:
            branch_recall = float(recall_score(g.at_risk_final, (g.p >= optimal_threshold).astype(int)))
            by_branch[b] = dict(n=int(len(g)), recall=branch_recall)

    # 5. Feature Importances
    if hasattr(selected_model, "feature_importances_"):
        raw_imp = selected_model.feature_importances_
    elif hasattr(selected_model, "named_steps") and hasattr(selected_model.named_steps["logisticregression"], "coef_"):
        raw_imp = np.abs(selected_model.named_steps["logisticregression"].coef_[0])
    else:
        raw_imp = np.ones(len(FEATURES)) / len(FEATURES)

    importance = sorted(
        [{"feature": f, "importance": float(v)} for f, v in zip(FEATURES, raw_imp)],
        key=lambda d: -d["importance"]
    )

    # 6. Atomic Model Artifact Serialization
    trained_at_str = time.strftime("%Y-%m-%d %H:%M:%S")
    bundle = dict(
        model=selected_model,
        name=best_name,
        features=FEATURES,
        threshold=optimal_threshold,
        means=X.mean().round(2).to_dict(),
        trained_at=trained_at_str,
        metrics=final_test_metrics
    )

    # Atomic write to prevent partial/corrupt state during retraining
    temp_model_path = ML_DIR / "model.joblib.tmp"
    joblib.dump(bundle, temp_model_path)
    os.replace(temp_model_path, MODEL_PATH)

    summary = dict(
        selected=best_name,
        trained_at=trained_at_str,
        threshold=optimal_threshold,
        target_min_recall=TARGET_MIN_RECALL,
        split_info=dict(
            train_students=int(gtr.nunique()),
            train_rows=int(len(Xtr)),
            val_students=int(gval.nunique()),
            val_rows=int(len(Xval)),
            test_students=int(gte.nunique()),
            test_rows=int(len(Xte)),
            total_students=int(df.student_id.nunique()),
            positive_rate=float(y.mean())
        ),
        n_train=int(len(Xtr)),
        n_test=int(len(Xte)),
        n_students=int(df.student_id.nunique()),
        positive_rate=float(y.mean()),
        comparison=comparison,
        cv_summary=cv_summaries,
        validation=validation_results[best_name],
        holdout=final_test_metrics,
        by_branch=by_branch,
        importance=importance,
        seconds=round(time.time() - t0, 1)
    )

    METRICS_PATH.write_text(json.dumps(summary, indent=2))
    print(f"\nArtifacts successfully written -> {MODEL_PATH.name} & {METRICS_PATH.name}")
    return summary


if __name__ == "__main__":
    main()
