"""Train PhishAware's two ML models and save them to ml/models/.

1. Email phishing classifier  - TF-IDF (word 1-2 grams) + Logistic Regression.
2. Employee risk model         - Logistic Regression over 8 behavioural features,
                                 predicting P(employee clicks at least one of their next 2 simulations).

The email classifier is also compared against Multinomial Naive Bayes and a Random Forest on the
same split. Logistic Regression stays the deployed model because it is explainable per word.

Both are trained on synthetic data generated here so the project is self-contained.
To use a real corpus, drop a CSV with columns `text,label` (1 = phishing) at
ml/data/emails.csv and it will be used instead of the synthetic generator.
"""
from __future__ import annotations

import json
import random
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import MultinomialNB
from sklearn.metrics import (accuracy_score, confusion_matrix, f1_score, precision_score, recall_score,
                             roc_auc_score, roc_curve)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline

ROOT = Path(__file__).parent
MODELS = ROOT / "models"
MODELS.mkdir(exist_ok=True)
rng = random.Random(7)
np_rng = np.random.default_rng(7)

RISK_FEATURES = [
    "open_rate", "click_rate", "submit_rate", "report_rate",
    "false_report_rate", "training_completion", "quiz_avg", "recent_click_rate",
]
RISK_TARGET = "Employee clicks at least one of their next 2 phishing simulations"

# --------------------------------------------------------------------------- emails
PHISH_SUBJ = [
    "URGENT: your password expires today", "Action required: verify your account",
    "Your account has been suspended", "Unusual sign-in activity detected",
    "Final notice: invoice overdue", "You have a new voicemail", "Delivery attempt failed",
    "Confirm your direct deposit details", "Quick favour - are you available?",
    "Document shared with you for e-signature", "Your mailbox is full", "Payment declined - update billing",
    "Security alert: confirm your identity", "Claim your bonus before Friday", "Tax refund pending",
]
PHISH_BODY = [
    "Dear user, your account will be locked within 24 hours unless you verify now.",
    "Click the link below to confirm your credentials and avoid suspension.",
    "We detected suspicious activity. Sign in immediately to secure your account.",
    "Please purchase gift cards and send me the codes. Keep this between us.",
    "A redelivery fee of $1.99 is required. Enter your card details to reschedule.",
    "Your password expires today. Keep your current password by logging in here.",
    "Open the attached invoice and enable content to view the document.",
    "Update your bank details on the new payroll portal before payday.",
    "Dear customer, failure to act will result in permanent account closure.",
    "Verify your identity by providing your login and password on the secure page.",
    "I need a wire transfer processed discreetly today, I am in meetings.",
    "Your mailbox storage is full. Validate your account to continue receiving email.",
    "You have won a prize. Confirm your details within 48 hours to claim it.",
    "Download the attached .zip file and run the installer to view your voicemail.",
]
PHISH_URL = ["http://185.22.14.9/login", "https://acme-corp.com.secure-portal.net/auth", "http://verify-account.info/reset",
             "https://officecloud-alerts.com/secure", "https://bit.ly/3xQz9", "https://acme-c0rp.com/login", ""]

LEGIT_SUBJ = [
    "Team lunch this Friday", "Q4 all-hands agenda", "Your expense report was approved",
    "Scheduled maintenance this weekend", "Notes from today's standup", "Welcome our new team members",
    "Updated holiday calendar", "Reminder: project review Thursday", "Design review feedback",
    "Monthly newsletter", "Parking lot resurfacing next week", "Sprint retro action items",
    "Your training certificate", "Office closed on Monday", "Re: draft proposal comments",
]
LEGIT_BODY = [
    "Hi team, lunch is at 12:30 in the kitchen. Let me know about dietary restrictions.",
    "The agenda is posted on the intranet. No action needed, see you there.",
    "Your expense report has been approved and will be reimbursed next payroll cycle.",
    "VPN will be unavailable Saturday night for planned upgrades. No action required.",
    "Thanks everyone for a great sprint. I've attached the notes in the shared folder.",
    "Please join me in welcoming our new colleagues to the engineering team.",
    "Attached is the updated holiday calendar for next year. Questions to HR.",
    "Quick reminder that the project review is on Thursday at 3pm in room 4B.",
    "I left a few comments on the design doc, mostly minor wording suggestions.",
    "Here are this month's highlights from across the company. Enjoy reading!",
    "Facilities will resurface the parking lot next week. Please use the north entrance.",
    "Great discussion today. Action items are tracked on the team board.",
    "Congratulations on completing the course. Your certificate is in the learning portal.",
    "Thanks for the draft, I think section two could use another example.",
]
LEGIT_URL = ["https://intranet.acme-corp.com/news", "https://acme-corp.com/benefits", ""]


def synth_email(label: int) -> str:
    if label:
        parts = [rng.choice(PHISH_SUBJ), *rng.sample(PHISH_BODY, k=rng.randint(1, 3)), rng.choice(PHISH_URL)]
        # Add some noise from legit language so the task isn't trivial.
        if rng.random() < 0.35:
            parts.append(rng.choice(LEGIT_BODY))
    else:
        parts = [rng.choice(LEGIT_SUBJ), *rng.sample(LEGIT_BODY, k=rng.randint(1, 3)), rng.choice(LEGIT_URL)]
        if rng.random() < 0.2:
            parts.append(rng.choice(["Please verify the numbers before Friday.", "Let me know if the link doesn't work.",
                                     "Sign in to the learning portal to view it.", "Payment for the vendor was processed."]))
    return " ".join(p for p in parts if p)


def email_dataset() -> tuple[pd.DataFrame, str]:
    real = ROOT / "data" / "emails.csv"
    if real.exists():
        df = pd.read_csv(real)
        print(f"Using real corpus: {len(df)} rows")
        return df[["text", "label"]], f"Real corpus (data/emails.csv, {len(df)} rows)"
    rows = [{"text": synth_email(l), "label": l} for l in [1] * 900 + [0] * 900]
    # Hard cases: phish written in plain business language, and safe mail that mentions
    # passwords/payments. Plus 4% label noise to mimic imperfect real-world labelling.
    for _ in range(220):
        rows.append({"text": " ".join([rng.choice(LEGIT_SUBJ), rng.choice(LEGIT_BODY), rng.choice(PHISH_URL[:4])]), "label": 1})
        rows.append({"text": " ".join([rng.choice(PHISH_SUBJ[:6]), rng.choice(LEGIT_BODY), rng.choice(LEGIT_URL)]), "label": 0})
    for r in rows:
        if rng.random() < 0.04:
            r["label"] = 1 - r["label"]
    return pd.DataFrame(rows).sample(frac=1, random_state=7), "Synthetic (generated by train.py, 4% label noise)"


def evaluate(y_true, proba, threshold: float = 0.5) -> dict:
    """Standard binary-classification report, including confusion matrix and ROC curve."""
    y_true = np.asarray(y_true)
    pred = (proba >= threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, pred, labels=[0, 1]).ravel()
    fpr, tpr, _ = roc_curve(y_true, proba)
    # Down-sample the ROC curve to at most ~40 points for the dashboard.
    idx = np.unique(np.linspace(0, len(fpr) - 1, min(40, len(fpr))).astype(int))
    return {
        "n": int(len(y_true)), "positives": int(y_true.sum()), "negatives": int(len(y_true) - y_true.sum()),
        "threshold": threshold,
        "accuracy": round(accuracy_score(y_true, pred), 4),
        "precision": round(precision_score(y_true, pred, zero_division=0), 4),
        "recall": round(recall_score(y_true, pred, zero_division=0), 4),
        "f1": round(f1_score(y_true, pred, zero_division=0), 4),
        "roc_auc": round(roc_auc_score(y_true, proba), 4),
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "roc_curve": [{"fpr": round(float(fpr[i]), 4), "tpr": round(float(tpr[i]), 4)} for i in idx],
    }


def make_email_pipeline(clf=None) -> Pipeline:
    return Pipeline([
        ("tfidf", TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True, token_pattern=r"(?u)\b[\w$.]+\b")),
        ("clf", clf if clf is not None else LogisticRegression(max_iter=2000, C=2.0)),
    ])


COMPARE = [
    ("Logistic Regression", "TF-IDF + Logistic Regression (C=2.0, L2)", lambda: LogisticRegression(max_iter=2000, C=2.0)),
    ("Multinomial Naive Bayes", "TF-IDF + Multinomial Naive Bayes (alpha=0.5)", lambda: MultinomialNB(alpha=0.5)),
    ("Random Forest", "TF-IDF + Random Forest (300 trees)", lambda: RandomForestClassifier(n_estimators=300, random_state=7, n_jobs=-1)),
]
SUMMARY = ("accuracy", "precision", "recall", "f1", "roc_auc")


def train_email_model():
    df, source = email_dataset()
    X_tr, X_te, y_tr, y_te = train_test_split(df.text, df.label, test_size=0.25, random_state=7, stratify=df.label)
    pipe = make_email_pipeline()
    cv = cross_val_score(make_email_pipeline(), X_tr, y_tr, cv=StratifiedKFold(5, shuffle=True, random_state=7), scoring="f1")
    pipe.fit(X_tr, y_tr)
    report = {
        "algorithm": "TF-IDF (word 1-2 grams, sublinear TF, min_df=2) + Logistic Regression (C=2.0, L2)",
        "dataset": {
            "source": source, "total": int(len(df)), "phishing": int(df.label.sum()), "legitimate": int(len(df) - df.label.sum()),
            "train_size": int(len(X_tr)), "test_size": int(len(X_te)), "split": "75/25 stratified, random_state=7",
            "vocabulary_size": int(len(pipe.named_steps["tfidf"].vocabulary_)),
        },
        "cross_validation": {"folds": 5, "metric": "f1", "mean": round(float(cv.mean()), 4), "std": round(float(cv.std()), 4)},
        "test": evaluate(y_te, pipe.predict_proba(X_te)[:, 1]),
    }
    ext = ROOT / "data" / "external_test.csv"
    if ext.exists():
        edf = pd.read_csv(ext)
        report["external_test"] = {
            "source": "Independent hand-written set (data/external_test.csv): different wording and brands than the training generator",
            **evaluate(edf.label, pipe.predict_proba(edf.text)[:, 1]),
        }
    # Same split, same features: compare alternative classifiers honestly (no tuning on the test set).
    edf = pd.read_csv(ext) if ext.exists() else None
    report["comparison"] = []
    for name, algo, make in COMPARE:
        p = make_email_pipeline(make()).fit(X_tr, y_tr)
        row = {"name": name, "algorithm": algo, "deployed": name == "Logistic Regression",
               "test": {k: v for k, v in evaluate(y_te, p.predict_proba(X_te)[:, 1]).items() if k in SUMMARY}}
        if edf is not None:
            row["external_test"] = {k: v for k, v in evaluate(edf.label, p.predict_proba(edf.text)[:, 1]).items() if k in SUMMARY}
        report["comparison"].append(row)
    joblib.dump(pipe, MODELS / "email_clf.joblib")
    return report


# --------------------------------------------------------------------------- risk
def risk_dataset(n: int = 4000) -> pd.DataFrame:
    """Simulate employees with a latent susceptibility and derive observable behaviour."""
    s = np_rng.beta(2, 4, n)                       # latent susceptibility
    trained = np_rng.beta(2, 2, n)                 # training engagement
    k = np_rng.integers(2, 12, n)                   # simulations received
    eff = np.clip(s * (1 - 0.7 * trained), 0, 1)
    clicks = np_rng.binomial(k, eff)
    opens = np.maximum(clicks, np_rng.binomial(k, np.clip(0.6 + 0.3 * s, 0, 1)))
    submits = np_rng.binomial(clicks, np.clip(0.3 + 0.5 * s, 0, 1))
    reports = np_rng.binomial(k - clicks, np.clip(0.6 - 0.6 * s + 0.3 * trained, 0, 1))
    false_rep = np.clip(np_rng.normal(0.05 + 0.08 * (1 - s), 0.06), 0, 1)
    quiz = np.clip(np_rng.normal(0.5 + 0.2 * trained - 0.3 * s, 0.15), 0, 1)
    # Behaviour drifts over time: current susceptibility differs a little from the long-run average.
    eff_now = np.clip(eff + np_rng.normal(0, 0.12, n), 0, 1)
    r = np.minimum(3, k)
    recent = np_rng.binomial(r, eff_now) / r                # click rate over the last (up to) 3 simulations
    df = pd.DataFrame({
        "open_rate": opens / k, "click_rate": clicks / k, "submit_rate": submits / k, "report_rate": reports / k,
        "false_report_rate": false_rep, "training_completion": trained, "quiz_avg": quiz, "recent_click_rate": recent,
    })
    # Label = FUTURE outcome, drawn independently of the observed history (no leakage): clicks at
    # least one of the next 2 simulations, driven by the employee's current susceptibility.
    df["label"] = (np_rng.binomial(2, eff_now) >= 1).astype(int)
    return df


def train_risk_model():
    df = risk_dataset()
    X_tr, X_te, y_tr, y_te = train_test_split(df[RISK_FEATURES], df.label, test_size=0.25, random_state=7)
    clf = LogisticRegression(max_iter=1000)
    clf.fit(X_tr.values, y_tr)
    proba = clf.predict_proba(X_te.values)[:, 1]
    metrics = {
        "algorithm": f"Logistic Regression over {len(RISK_FEATURES)} behavioural features",
        "target": RISK_TARGET,
        "features": RISK_FEATURES,
        "leakage_control": "Features summarise past simulations only; the label is drawn from 2 future simulations that no feature can see.",
        "score": "risk score = round(100 × P(target)), clipped to 1–99; awareness score = 100 − risk score",
        "dataset": {"source": "Synthetic employee population (latent susceptibility model). Not real employees.", "total": int(len(df)),
                    "train_size": int(len(X_tr)), "test_size": int(len(X_te)), "positive_rate": round(float(df.label.mean()), 4)},
        "test": evaluate(y_te, proba),
        "coefficients": {f: round(float(c), 3) for f, c in zip(RISK_FEATURES, clf.coef_[0])},
        "intercept": round(float(clf.intercept_[0]), 3),
    }
    joblib.dump({"model": clf, "features": RISK_FEATURES}, MODELS / "risk_model.joblib")
    return metrics


if __name__ == "__main__":
    report = {"email_classifier": train_email_model(), "risk_model": train_risk_model()}
    (MODELS / "metrics.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))
