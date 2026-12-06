"""Train PhishAware's two ML models and save them to ml/models/.

1. Email phishing classifier  - TF-IDF (word 1-2 grams) + Logistic Regression.
2. Employee risk model         - Logistic Regression over behavioural features,
                                 predicting P(employee falls for the next simulation).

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
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

ROOT = Path(__file__).parent
MODELS = ROOT / "models"
MODELS.mkdir(exist_ok=True)
rng = random.Random(7)
np_rng = np.random.default_rng(7)

RISK_FEATURES = [
    "open_rate", "click_rate", "submit_rate", "report_rate",
    "false_report_rate", "training_completion", "quiz_avg",
]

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


def email_dataset() -> pd.DataFrame:
    real = ROOT / "data" / "emails.csv"
    if real.exists():
        df = pd.read_csv(real)
        print(f"Using real corpus: {len(df)} rows")
        return df[["text", "label"]]
    rows = [{"text": synth_email(l), "label": l} for l in [1] * 900 + [0] * 900]
    # Hard cases: phish written in plain business language, and safe mail that mentions
    # passwords/payments. Plus 4% label noise to mimic imperfect real-world labelling.
    for _ in range(220):
        rows.append({"text": " ".join([rng.choice(LEGIT_SUBJ), rng.choice(LEGIT_BODY), rng.choice(PHISH_URL[:4])]), "label": 1})
        rows.append({"text": " ".join([rng.choice(PHISH_SUBJ[:6]), rng.choice(LEGIT_BODY), rng.choice(LEGIT_URL)]), "label": 0})
    for r in rows:
        if rng.random() < 0.04:
            r["label"] = 1 - r["label"]
    return pd.DataFrame(rows).sample(frac=1, random_state=7)


def train_email_model():
    df = email_dataset()
    X_tr, X_te, y_tr, y_te = train_test_split(df.text, df.label, test_size=0.25, random_state=7, stratify=df.label)
    pipe = Pipeline([
        ("tfidf", TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True, token_pattern=r"(?u)\b[\w$.]+\b")),
        ("clf", LogisticRegression(max_iter=2000, C=2.0)),
    ])
    pipe.fit(X_tr, y_tr)
    pred = pipe.predict(X_te)
    proba = pipe.predict_proba(X_te)[:, 1]
    metrics = {
        "accuracy": round(accuracy_score(y_te, pred), 4), "precision": round(precision_score(y_te, pred), 4),
        "recall": round(recall_score(y_te, pred), 4), "f1": round(f1_score(y_te, pred), 4),
        "roc_auc": round(roc_auc_score(y_te, proba), 4), "n_train": int(len(X_tr)), "n_test": int(len(X_te)),
    }
    joblib.dump(pipe, MODELS / "email_clf.joblib")
    return metrics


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
    df = pd.DataFrame({
        "open_rate": opens / k, "click_rate": clicks / k, "submit_rate": submits / k, "report_rate": reports / k,
        "false_report_rate": false_rep, "training_completion": trained, "quiz_avg": quiz,
    })
    df["label"] = (np_rng.binomial(2, eff) >= 1).astype(int)  # falls for any of the next 3 simulations
    return df


def train_risk_model():
    df = risk_dataset()
    X_tr, X_te, y_tr, y_te = train_test_split(df[RISK_FEATURES], df.label, test_size=0.25, random_state=7)
    clf = LogisticRegression(max_iter=1000)
    clf.fit(X_tr.values, y_tr)
    proba = clf.predict_proba(X_te.values)[:, 1]
    metrics = {"roc_auc": round(roc_auc_score(y_te, proba), 4), "n_train": int(len(X_tr)),
               "coefficients": {f: round(float(c), 3) for f, c in zip(RISK_FEATURES, clf.coef_[0])},
               "intercept": round(float(clf.intercept_[0]), 3)}
    joblib.dump({"model": clf, "features": RISK_FEATURES}, MODELS / "risk_model.joblib")
    return metrics


if __name__ == "__main__":
    report = {"email_classifier": train_email_model(), "risk_model": train_risk_model()}
    (MODELS / "metrics.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))
