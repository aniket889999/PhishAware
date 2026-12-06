# PhishAware — Employee Phishing Simulation & Security Awareness Platform

PhishAware runs **safe, in-app phishing simulations**, measures each employee's **human-risk score with machine learning**, and gives them **training right after they make a mistake**. It has two portals: an **Admin Console** for the security team and an **Employee Portal** with a simulated inbox, training, quizzes and gamification.

> **Ethics by design.** Simulations go only to the in-app inbox; no real email is sent. The simulated login pages **never read or send what the user types**. Only the fact that the form was submitted is recorded, and an automated test checks this. Every brand in the templates is fictional.

---

## 1. Market research: what exists today and what we improved

| Product | Type | Strengths | Gaps PhishAware addresses |
|---|---|---|---|
| **GoPhish** (open source) | Campaign framework | Sends email, tracks opens and clicks, landing pages | No built-in training, no risk scoring, no employee portal, no ready-made templates |
| **King Phisher / Phishing Frenzy** (open source) | Red-team tooling | Flexible campaigns | Built for pentesters, not awareness programmes; dated UIs |
| **KnowBe4** (commercial) | Security-awareness training + simulations | Phish-prone %, Phish Alert Button, risk scores, training at the point of failure | Expensive, closed source; the risk model is a black box |

**What PhishAware adds, combining the best of both:**
1. **Phish-prone % (PPP)** benchmarked against an industry baseline (~33% for untrained users, vendor-reported).
2. **Explainable ML risk score.** A logistic-regression model with per-factor contributions ("Clicks links ↑ risk", "Reports phish ↓ risk"). KnowBe4's scores are opaque.
3. **Report Phish button** with instant feedback, plus **legitimate decoy emails**, so the score also catches over-reporting (false positives), not just clicks.
4. **Point-of-failure teachable moment.** The landing page highlights the exact red flags in the email the user fell for.
5. **Auto-assigned remedial training** matched to the attack type (credential lure → MFA module, BEC → CEO-fraud module…).
6. **NLP Email Analyzer.** Employees can paste any suspicious email and get a TF-IDF + logistic-regression verdict, combined with rule-based red flags.
7. **Gamification:** points, badges and individual + department leaderboards.
8. **Compliance exports:** CSV risk register and campaign report, plus an admin audit log (maps to ISO 27001 A.6.3, SOC 2 CC2.2, PCI-DSS 12.6).

---

## 2. Features

### Admin Console
- **Overview dashboard:** PPP vs. baseline, report rate, median time-to-report, average risk, click-rate improvement over time, campaign trend chart, risk distribution, simulation funnel, department risk, highest-risk employees, live activity feed, ML-engine status.
- **Campaigns:** 3-step wizard (template with red-flag preview → audience and settings → review and launch), drafts, launch, complete, delete. Per-campaign recipients table, department analytics, timing, and a *Simulate responses* demo button.
- **Employees & Risk:** search, filter, sort, bulk-assign training, add employee, and a detail page with risk gauge, explainable factors, simulation history and training record.
- **Template library:** 8 phishing templates (credential harvesting, BEC, malicious link, malicious attachment) at 3 difficulty levels, plus 4 legitimate decoys. Template builder with live preview.
- **Training analytics:** per-module enrolment, completion and average quiz score.
- **Reports:** CSV exports (with CSV-injection protection), campaign comparison chart, audit log.
- **Adaptive simulation:** an optional campaign mode that gives each employee a lure matched to their last 4 results.
  - **Beginner:** simple lures with obvious red flags.
  - **Intermediate:** fake logins and malicious attachments.
  - **Advanced:** spear-phishing personalised with `{{first_name}}` / `{{department}}`, plus CEO fraud.
  - Repeated clickers drop back to Beginner and get extra beginner training.
  - Campaign results break down by level.
- **Pre/Post Comparison:** pick a baseline and a follow-up campaign to compare the same employees (matched cohort) before and after training.
  - Metrics: click, report and credential-submission rates, training completion, and average risk from point-in-time snapshots.
  - Click rate of trained vs. untrained employees, per-department change, and per-employee change.
  - Clearly labelled as sample data.
- **Department Analytics:** department comparison, a highest-risk department callout, training completion per department, a department × month click-rate heatmap, a monthly trend vs. the organisation, and a ranking.
- **Project Evaluation:** a research dashboard covering:
  - dataset and algorithm details
  - accuracy, precision, recall, F1 and ROC-AUC on a held-out test set **and** a separate external test set
  - confusion matrices, ROC curves and risk-model coefficients
  - a training-impact summary and live automated test results
  - security-control status, limitations and future scope

### Employee Portal
- **Dashboard:** personal risk gauge, **awareness score (100 − risk) with its history after every simulation**, current **simulation level** and why, "what drives your score", click and report rates vs. the org average, points, badges, assigned training, tip of the day, recent results.
- **Simulated inbox:** a mail-client UI mixing phishing and legitimate emails, with **Report Phish** (and an optional reason), delete, link hover target, attachments.
- **Landing pages:** simulated sign-in, "Enable Content" attachment trap, or click-only, each followed by the **teachable moment**.
- **Training:** 6 micro-modules (sectioned lessons) with graded quizzes (70% to pass) and explanations.
- **Leaderboard** and an **Email Analyzer**: explainable indicators are grouped into four categories (suspicious sender domain, urgent language, suspicious links or attachments, requests for sensitive information), and the result is clearly labelled as a *model prediction*, not a confirmed verdict.

---

## 3. Architecture

```
┌──────────────────────┐   /api (JWT)   ┌───────────────────────────┐   HTTP   ┌──────────────────────────┐
│  React 18 + Vite     │ ─────────────▶ │  Node.js + Express        │ ───────▶ │  Python Flask ML service │
│  Tailwind v4,        │                │  routes: auth/admin/me/   │          │  • TF-IDF + LogReg email │
│  Recharts, Lucide    │ ◀───────────── │  track/tools              │ ◀─────── │    classifier            │
│  (client/)           │                │  node:sqlite (SQLite WAL) │          │  • LogReg risk model     │
└──────────────────────┘                │  (server/)                │          │  (ml/)                   │
                                        └───────────────────────────┘          └──────────────────────────┘
```
- If the ML service is down, the API automatically switches to an equivalent **rule-based model**, so the platform keeps working.
- **Data model:** `users`, `templates`, `campaigns`, `emails` (one row per delivered simulation, with opened/clicked/submitted/reported/deleted timestamps), `events` (timeline), `modules`, `progress`, `audit_log`.
- **Security:**
  - Secrets come from environment variables (`.env`, see `.env.example`): no default JWT secret. Production refuses to start without `JWT_SECRET`; development uses a random per-process secret.
  - JWT is HS256-only with a 12 h expiry. Passwords are hashed with bcrypt; real passwords are never stored, and simulated login pages never transmit what is typed.
  - Strict role-based access control: forbidden attempts are logged.
  - Schema validation (type, length, enum, pattern) on every write endpoint.
  - A CORS allow-list (`CORS_ORIGIN`), rate-limited login with timing-safe failures, and Helmet with a strict CSP.
  - Parameterised SQL everywhere, request IDs, central error handling (no stack traces leak) and an audit log for auth and admin actions.
  - Phish verdicts and red flags are only revealed after the user acts.

### ML models (`ml/train.py`)
| Model | Features | Metrics (held-out) |
|---|---|---|
| Email phishing classifier | TF-IDF word 1–2 grams → logistic regression | Held-out: accuracy 96.4%, precision 95.4%, recall 97.5%, F1 0.964, ROC-AUC 0.967 · 5-fold CV F1 0.959 ± 0.009 · **External hand-written set (`ml/data/external_test.csv`)**: accuracy 88.0%, precision 80.7%, recall 100%, F1 0.893, ROC-AUC 0.986 |
| Employee risk model | open, click, submit and report rates; false-report rate; training completion; quiz average | ROC-AUC 0.65 (predicting future behaviour is noisy; the value is in the explainable factors) |

All metrics, confusion matrices and ROC curves are written to `ml/models/metrics.json` and shown on the **Project Evaluation** page. The drop on the external set is reported deliberately: it shows how the model behaves on writing styles it has never seen. Both models train on **synthetic data generated in the script**, with hard cases and 4% label noise. To train on a real corpus (e.g. a public phishing-email dataset), place `ml/data/emails.csv` with columns `text,label` and re-run `python3 ml/train.py`.

---

## 4. Getting started

**Requirements:** Node.js ≥ 22.5 (for built-in `node:sqlite`), Python ≥ 3.10.

```bash
npm install          # root (concurrently)
npm run setup        # installs server + client deps, Python deps, trains models
cp .env.example .env # then set JWT_SECRET (e.g. `openssl rand -hex 32`)
npm run dev          # API :4000, React :5173, ML :5001
```
The UI follows the [Untitled UI v2.0](https://www.figma.com/community/file/1020079203222518115) design system (colour styles, typography, shadows, components).

Open http://localhost:5173 and use the **demo account** buttons:

| Role | Email | Password |
|---|---|---|
| Admin | admin@acme-corp.com | Admin@123 |
| Employee | aarav.sharma@acme-corp.com | Password@123 |

All 24 employees use `Password@123` (e.g. `riya.verma@acme-corp.com`).

Other commands:
```bash
npm run seed     # reset the demo database
npm test         # 14 API integration tests; also writes server/data/test-results.xml (shown on Project Evaluation)
npm run build && npm start   # production: Express serves client/dist
```
Environment (`.env`): `JWT_SECRET` (≥ 32 chars, required in production), `API_PORT` (default 4000), `CORS_ORIGIN` (default http://localhost:5173), `ML_URL` (default http://127.0.0.1:5001), `DB_PATH`, `NODE_ENV`.

### Suggested demo script (5 minutes)
1. **Admin → Overview:** PPP vs. baseline, a falling click rate and a rising report rate across 5 historical campaigns.
2. **Employee (Aarav) → Inbox:** open *Action needed: confirm direct-deposit details* → click **Open payroll portal** → sign in → teachable moment.
3. Back in **Training:** credential-safety and Phishing 101 have been auto-assigned → complete a quiz.
4. **Admin → Campaigns → December Payroll Phish (Live):** Aarav's click appears; press *Simulate responses*, then *Complete*.
5. **Admin → Employees → Aarav:** risk factors updated. **Reports:** export the CSV.
6. **Email Analyzer:** try the sample emails.

---

## 5. Project structure
```
phishaware/
├── client/                 React app
│   └── src/{pages/admin, pages/employee, pages/shared, components}
├── server/                 Express API
│   ├── src/{routes, lib/{risk,sim,stats,content,auth}.js, db.js, seed.js, index.js}
│   └── test/api.test.js
└── ml/                     Flask service + training (train.py, app.py)
```

## 6. Future scope
Real SMTP delivery with SPF/DKIM-aligned sending domains (GoPhish-style) · Outlook/Gmail report-button add-ins · Azure AD / Google Workspace user sync and SSO · smishing (SMS) and vishing simulations · LLM-generated, per-department templates · randomised control groups for causal training-impact measurement · multi-tenant SaaS mode.
