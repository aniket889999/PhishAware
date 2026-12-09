"""Unit tests for the PhishAware ML service and training pipeline.

Run from the project root:  npm run test:ml   (or: python -m unittest discover -s ml/tests -v)
"""
import json
import sys
import unittest
from pathlib import Path

import numpy as np

ML = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML))

import app as service  # noqa: E402  (trains models on first import if they are missing)
import train  # noqa: E402


class ServiceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = service.app.test_client()

    def test_health(self):
        r = self.client.get("/health")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.get_json()["ok"])

    def test_analyze_separates_phish_from_legitimate(self):
        phish = self.client.post("/analyze", json={
            "sender": "it-support@acme-corp-helpdesk.net", "subject": "URGENT: password expires in 1 hour",
            "body": "Verify your account immediately to avoid suspension http://185.22.14.9/reset", "url": ""}).get_json()
        legit = self.client.post("/analyze", json={
            "sender": "maya.chen@acme-corp.com", "subject": "Notes from standup",
            "body": "Thanks for a great sprint, notes are in the shared folder.", "url": ""}).get_json()
        self.assertGreater(phish["probability"], 0.5)
        self.assertLess(legit["probability"], 0.5)
        self.assertIsInstance(phish["top_terms"], list)

    def test_risk_scores_are_bounded_and_explained(self):
        users = [
            {"id": 1, "features": {f: 0 for f in train.RISK_FEATURES} | {"report_rate": 1, "training_completion": 1, "quiz_avg": 1}},
            {"id": 2, "features": {f: 0 for f in train.RISK_FEATURES} | {"click_rate": 1, "submit_rate": 1, "recent_click_rate": 1, "open_rate": 1}},
        ]
        res = {r["id"]: r for r in self.client.post("/risk", json={"users": users}).get_json()["results"]}
        for r in res.values():
            self.assertTrue(1 <= r["score"] <= 99)
            self.assertEqual(len(r["factors"]), len(train.RISK_FEATURES))
        self.assertGreater(res[2]["score"], res[1]["score"], "habitual clicker must score riskier than a vigilant reporter")

    def test_risk_handles_missing_features(self):
        r = self.client.post("/risk", json={"users": [{"id": 9, "features": {}}]}).get_json()["results"][0]
        self.assertTrue(1 <= r["score"] <= 99)

    def test_metrics_endpoint_matches_file(self):
        self.assertEqual(self.client.get("/metrics").get_json(), json.loads((ML / "models" / "metrics.json").read_text()))


class TrainingPipelineTests(unittest.TestCase):
    def test_metrics_report_is_consistent(self):
        m = json.loads((ML / "models" / "metrics.json").read_text())
        rm = m["risk_model"]
        self.assertEqual(rm["target"], train.RISK_TARGET)
        self.assertEqual(rm["features"], train.RISK_FEATURES)
        self.assertEqual(set(rm["coefficients"]), set(train.RISK_FEATURES))
        names = [c["name"] for c in m["email_classifier"]["comparison"]]
        self.assertEqual(names, ["Logistic Regression", "Multinomial Naive Bayes", "Random Forest"])
        for row in m["email_classifier"]["comparison"]:
            for k in ("accuracy", "precision", "recall", "f1", "roc_auc"):
                self.assertTrue(0 <= row["test"][k] <= 1)

    def test_risk_dataset_has_no_label_leakage(self):
        df = train.risk_dataset(400)
        self.assertEqual(list(df.columns), train.RISK_FEATURES + ["label"])
        self.assertTrue(((df[train.RISK_FEATURES] >= 0) & (df[train.RISK_FEATURES] <= 1)).all().all())
        self.assertTrue(set(df.label.unique()) <= {0, 1})

    def test_evaluate_on_a_known_case(self):
        out = train.evaluate(np.array([0, 0, 1, 1]), np.array([0.1, 0.6, 0.4, 0.9]), 0.5)
        self.assertEqual(out["confusion_matrix"], {"tn": 1, "fp": 1, "fn": 1, "tp": 1})
        self.assertAlmostEqual(out["accuracy"], 0.5)
        self.assertAlmostEqual(out["roc_auc"], 0.75)


if __name__ == "__main__":
    unittest.main()
