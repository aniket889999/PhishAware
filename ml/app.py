"""PhishAware ML microservice (Flask).

POST /analyze  {sender, subject, body, url}      -> phishing probability + top terms
POST /risk     {users: [{id, features: {...}}]}  -> risk score (0-100) + explainable factors
GET  /health                                     -> liveness check
GET  /metrics                                    -> evaluation report written by train.py

Risk target: P(employee clicks at least one of their next 2 phishing simulations).
"""
from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
from flask import Flask, jsonify, request

ROOT = Path(__file__).parent
MODELS = ROOT / "models"
def _stale() -> bool:
    """Retrain when models are missing or were trained with an older feature set."""
    if not (MODELS / "email_clf.joblib").exists() or not (MODELS / "risk_model.joblib").exists():
        return True
    from train import RISK_FEATURES as CURRENT
    return joblib.load(MODELS / "risk_model.joblib").get("features") != CURRENT


if _stale():
    import train  # noqa: F401  (train on first start)
    from train import train_email_model, train_risk_model
    report = {"email_classifier": train_email_model(), "risk_model": train_risk_model()}
    (MODELS / "metrics.json").write_text(json.dumps(report, indent=2))

email_clf = joblib.load(MODELS / "email_clf.joblib")
risk_bundle = joblib.load(MODELS / "risk_model.joblib")
risk_clf, RISK_FEATURES = risk_bundle["model"], risk_bundle["features"]
METRICS = json.loads((MODELS / "metrics.json").read_text())

LABELS = {
    "click_rate": "Clicks simulated phishing links", "submit_rate": "Submits credentials on fake pages",
    "open_rate": "Opens suspicious emails", "report_rate": "Reports phishing emails",
    "training_completion": "Training completion", "quiz_avg": "Quiz performance",
    "false_report_rate": "Cautious reporting of safe emails",
    "recent_click_rate": "Clicks in the last 3 simulations",
}

app = Flask(__name__)


@app.get("/health")
def health():
    return jsonify({"ok": True})


@app.get("/metrics")
def metrics():
    """Full evaluation report written by train.py (dataset, CV, confusion matrices, ROC curves)."""
    return jsonify(json.loads((MODELS / "metrics.json").read_text()))


@app.post("/analyze")
def analyze():
    d = request.get_json(force=True) or {}
    text = " ".join(str(d.get(k, "")) for k in ("subject", "body", "url"))
    prob = float(email_clf.predict_proba([text])[0, 1])
    # Explain: which tokens in this email push it toward "phishing".
    tfidf, clf = email_clf.named_steps["tfidf"], email_clf.named_steps["clf"]
    vec = tfidf.transform([text])
    contrib = vec.multiply(clf.coef_[0]).tocoo()
    names = tfidf.get_feature_names_out()
    terms = sorted(((names[j], float(v)) for j, v in zip(contrib.col, contrib.data) if v > 0), key=lambda x: -x[1])[:8]
    return jsonify({"probability": round(prob, 4), "top_terms": [{"term": t, "weight": round(w, 3)} for t, w in terms]})


@app.post("/risk")
def risk():
    users = (request.get_json(force=True) or {}).get("users", [])
    if not users:
        return jsonify({"results": []})
    X = np.array([[float(u["features"].get(f, 0) or 0) for f in RISK_FEATURES] for u in users])
    probs = risk_clf.predict_proba(X)[:, 1]
    coef = risk_clf.coef_[0]
    results = []
    for u, row, p in zip(users, X, probs):
        factors = [{"key": f, "label": LABELS[f], "impact": round(float(c * v), 3)} for f, c, v in zip(RISK_FEATURES, coef, row)]
        factors.sort(key=lambda x: -abs(x["impact"]))
        # Score = model probability of clicking at least one of the next 2 simulations, as 0-100.
        score = int(round(100 * p))
        results.append({"id": u["id"], "score": max(1, min(99, score)), "probability": round(float(p), 4), "factors": factors})
    return jsonify({"results": results})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5001)
