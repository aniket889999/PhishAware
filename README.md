<div align="center">

# 🛡️ PhishAware

### Employee Phishing Simulation & Security Awareness Platform

Run safe phishing simulations, measure human risk with explainable machine learning, and train employees at the moment they make a mistake.

![React](https://img.shields.io/badge/React-18-61dafb?logo=react&logoColor=white)
![Node](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003b57?logo=sqlite&logoColor=white)
![Python](https://img.shields.io/badge/Python-Flask%20%2B%20scikit--learn-3776ab?logo=python&logoColor=white)
![Tests](https://img.shields.io/badge/tests-14%20passing-12b76a)

</div>

---

## Table of contents
1. [What is PhishAware?](#1-what-is-phishaware)
2. [Key features](#2-key-features)
3. [Workflow demo videos](#3-workflow-demo-videos)
4. [Architecture](#4-architecture)
5. [Machine learning](#5-machine-learning)
6. [Security](#6-security)
7. [Getting started](#7-getting-started)
8. [Testing](#8-testing)
9. [API reference](#9-api-reference)
10. [Project structure](#10-project-structure)
11. [Limitations and future scope](#11-limitations-and-future-scope)

---

## 1. What is PhishAware?

Most data breaches start with a human clicking a phishing link. PhishAware helps an organisation measure and reduce that risk. It works in a continuous loop:

```
Create campaign → Deliver simulation → Employee reports or clicks → Teachable moment
      ↑                                                                    ↓
Adaptive next level ← ML risk score updated ← Training auto-assigned ←─────┘
```

It has two portals:

| Admin Console (security team) | Employee Portal (staff) |
|---|---|
| Campaigns, templates and adaptive simulations | Simulated inbox with a **Report Phish** button |
| Employee risk scores with explainable factors | Personal risk score, awareness score and progress |
| Pre/post training comparison and department analytics | Micro-training modules with graded quizzes |
| Project evaluation dashboard, reports and audit log | Points, badges, leaderboard and an email analyzer |

> **Ethics by design.**
> - Simulations go only to the in-app inbox; no real email is ever sent.
> - Simulated login pages **never read or transmit what the user types**. Only the fact that the form was submitted is recorded, and an automated test checks this.
> - Every brand in the templates is fictional.
> - Risk scores are used to target training, not to discipline staff.

### How it compares
| Product | Gap that PhishAware addresses |
|---|---|
| **GoPhish** (open source) | No training, no risk scoring, no employee portal |
| **King Phisher / Phishing Frenzy** | Built for pentesters, not awareness programmes |
| **KnowBe4** (commercial) | Expensive and closed; its risk score is a black box. PhishAware's score shows every contributing factor |

---

## 2. Key features

### 🎯 Phishing simulation
- **11 phishing templates** across three difficulty levels, plus **4 legitimate decoy emails** so over-reporting is measured too.
  - Categories: credential harvesting, CEO fraud (BEC), malicious links, malicious attachments and spear-phishing.
- **Campaign wizard:** choose a template (with a red-flag preview), choose the audience and settings, review, then launch.
- **Three landing experiences:** a fake sign-in page, an "Enable Content" attachment trap, or a click-only page. Each ends in a **teachable moment** that highlights the exact red flags the employee missed.
- A **Simulate responses** button fills a campaign with realistic behaviour for demos.

### 🧭 Adaptive simulation
Each employee's **last 4 simulations** decide which level of email they get next:

| Level | What they receive | Who gets it |
|---|---|---|
| **Beginner** | Simple lures with obvious red flags | Clicked at least half of recent simulations, or recently submitted data |
| **Intermediate** | Fake login pages and malicious attachments | Everyone in between |
| **Advanced** | Spear-phishing personalised with `{{first_name}}` and `{{department}}`, plus CEO fraud | No clicks and a report rate of at least 50% |

- Employees with 2 or more failures automatically get **extra beginner training**.
- Campaign results break down by level.

### 📊 Analytics and research
- **Overview:** phish-prone % against an industry baseline, report rate, median time to report, the trend across campaigns, the risk distribution and a live activity feed.
- **Pre/Post Comparison:** the **same employees** (a matched cohort) before and after training.
  - Compares click, report and credential-submission rates, training completion and average risk.
  - Average risk uses point-in-time snapshots, so each side reflects only what was known at that campaign.
  - Also shows trained vs. untrained employees, and the change per department and per employee.
- **Department Analytics:** a highest-risk department callout, department comparison, training completion per department, a **department × month heatmap**, the monthly trend and a ranking.
- **Project Evaluation:** a research dashboard with:
  - dataset and algorithm details
  - accuracy, precision, recall, F1 and ROC-AUC, confusion matrices and ROC curves
  - live test results and the status of the security controls
  - limitations and future scope
- **Reports:** CSV exports with formula-injection protection, a campaign comparison and an audit log.

> All analytics are computed from the seeded **demo organisation** (24 simulated employees in 6 departments) and are labelled as sample data in the UI.

### 🎓 Employee experience
- A **dashboard** showing:
  - their risk score with what drives it, and an awareness score (100 − risk) with its history
  - their simulation level, points and badges
- A **simulated inbox** that mixes phishing and legitimate email, with link hover targets, attachments and a Report Phish button that gives instant feedback.
- **6 training modules** with sectioned lessons and graded quizzes (70% to pass). Remedial training is assigned automatically and matched to the type of attack.
- An **Email Analyzer**: paste any email to get a phishing probability with explainable indicators in four groups:
  - suspicious sender domain
  - urgent or threatening language
  - suspicious links or attachments
  - requests for sensitive information or money

  The result is clearly labelled as a *model prediction*, not a confirmed verdict.

---

## 3. Workflow demo videos

Screen recordings of every workflow are in [`docs/recordings/`](docs/recordings). Click a video name to watch it on GitHub:

| # | Video | What it shows |
|---|---|---|
| 1 | [`01-login-and-admin-overview.mp4`](docs/recordings/01-login-and-admin-overview.mp4) | Role-based login and the organisation-wide risk dashboard |
| 2 | [`02-create-and-launch-campaign.mp4`](docs/recordings/02-create-and-launch-campaign.mp4) | Campaign wizard → launch → simulated responses → results → complete |
| 3 | [`03-employee-reports-phish.mp4`](docs/recordings/03-employee-reports-phish.mp4) | Employee inspects a suspicious email and reports it |
| 4 | [`04-employee-clicks-and-trains.mp4`](docs/recordings/04-employee-clicks-and-trains.mp4) | Click → fake sign-in → teachable moment → training module and quiz |
| 5 | [`05-adaptive-simulation.mp4`](docs/recordings/05-adaptive-simulation.mp4) | Per-employee levels, adaptive launch and results by level |
| 6 | [`06-risk-scoring-and-training-assignment.mp4`](docs/recordings/06-risk-scoring-and-training-assignment.mp4) | Explainable ML risk and bulk training assignment |
| 7 | [`07-pre-post-and-department-analytics.mp4`](docs/recordings/07-pre-post-and-department-analytics.mp4) | Training-impact comparison, heatmap and reports |
| 8 | [`08-project-evaluation.mp4`](docs/recordings/08-project-evaluation.mp4) | Model metrics, confusion matrices, ROC curves, tests and security |
| 9 | [`09-email-analyzer.mp4`](docs/recordings/09-email-analyzer.mp4) | Explainable analysis of three sample emails |

---

## 4. Architecture

```
┌────────────────────────┐  /api + JWT  ┌──────────────────────────────┐  HTTP  ┌────────────────────────────┐
│  React 18 + Vite       │ ───────────▶ │  Node.js 22 + Express 5      │ ─────▶ │  Python Flask ML service   │
│  Tailwind v4           │              │  auth · admin · analytics ·  │        │  • TF-IDF + LogReg email   │
│  (Untitled UI design)  │ ◀─────────── │  me · track · tools routes   │ ◀───── │    classifier              │
│  Recharts · Lucide     │              │  node:sqlite (SQLite, WAL)   │        │  • LogReg risk model       │
└────────────────────────┘              └──────────────────────────────┘        └────────────────────────────┘
       client/ :5173                            server/ :4000                           ml/ :5001
```

- **Graceful fallback:** if the ML service is down, the API switches to an equivalent rule-based model, so the platform keeps working.
- **Data model:**
  - `users`, `templates`, `campaigns`
  - `emails`: one row per delivered simulation, with opened/clicked/submitted/reported timestamps and the simulation level
  - `events`: the timeline
  - `modules`, `progress`, `audit_log`
- **Point-in-time risk:** a risk score can be computed "as of" any date. This powers the pre/post comparison and the risk history charts.

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, Tailwind CSS v4, Recharts, lucide-react, React Router |
| Backend | Node.js 22 (`node:sqlite`), Express 5, jsonwebtoken, bcryptjs, helmet, cors, express-rate-limit, morgan |
| ML | Python 3, Flask, scikit-learn, pandas, numpy |
| Testing | `node:test` integration tests with JUnit output |

---

## 5. Machine learning

### Email phishing classifier
**TF-IDF (word 1–2 grams) → logistic regression**, trained on 2,240 synthetic emails with hard cases and 4% label noise.

| Evaluation set | n | Accuracy | Precision | Recall | F1 | ROC-AUC |
|---|---|---|---|---|---|---|
| Held-out test (synthetic) | 560 | 96.4% | 95.4% | 97.5% | 96.4% | 96.7% |
| **External hand-written set** | 50 | 88.0% | 80.7% | 100% | 89.3% | 98.6% |

- 5-fold cross-validated F1 is **0.959 ± 0.009**.
- The external set (`ml/data/external_test.csv`) uses different wording and brands from the training generator. Accuracy is lower there: the model over-flags some legitimate emails, but it missed no phishing. This is reported deliberately, as an honest test of generalisation.

### Employee risk model
- **Logistic regression** on 7 behavioural features:
  - open, click, submit and report rates
  - false-report rate
  - training completion
  - quiz average
- It predicts whether an employee will fail one of their next two simulations, with a ROC-AUC of 0.65. Predicting human behaviour is noisy; the value is in the **explainable per-factor contributions**.
- Levels: **Low < 35 ≤ Medium < 55 ≤ High < 72 ≤ Critical**.

All metrics, confusion matrices and ROC curves are written to `ml/models/metrics.json` and shown on the **Project Evaluation** page. To train on a real corpus, put a `ml/data/emails.csv` file with `text,label` columns in place and run `python3 ml/train.py`.

---

## 6. Security

| Control | Implementation |
|---|---|
| Secrets | Loaded from `.env`, with **no default JWT secret**. Production refuses to start without one; development uses a random per-process secret |
| Authentication | JWT, HS256 only, 12-hour expiry. Login is rate-limited and failure timing is equalised |
| Passwords | bcrypt hashing. Simulated login pages never transmit typed input |
| Authorisation | Strict role-based access: admin routes require the admin role, and forbidden attempts are logged |
| Input validation | Schema validation (type, length, enum, pattern) on every write endpoint |
| Browser protections | CORS allow-list (`CORS_ORIGIN`); helmet with a strict Content-Security-Policy and `frame-ancestors 'none'` |
| Data | Parameterised SQL everywhere; CSV formula-injection guard |
| Errors and logging | Central error handler (no stack traces leak), request IDs and an audit log for auth and admin actions |
| Privacy | Phish verdicts and red flags are only revealed after the employee acts |

---

## 7. Getting started

**Requirements:** Node.js ≥ 22.5 (for the built-in `node:sqlite`) and Python ≥ 3.10.

```bash
git clone https://github.com/aniket889999/PhishAware.git
cd PhishAware
npm install            # root tooling
npm run setup          # server + client dependencies, Python dependencies, trains the ML models
cp .env.example .env   # then set JWT_SECRET, e.g. openssl rand -hex 32
npm run dev            # API :4000 · React :5173 · ML :5001
```

Open **http://localhost:5173** and use the demo account buttons:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@acme-corp.com` | `Admin@123` |
| Employee | `aarav.sharma@acme-corp.com` | `Password@123` |

All 24 demo employees use `Password@123` (e.g. `riya.verma@acme-corp.com`).

| Command | Purpose |
|---|---|
| `npm run dev` | Run the API, web client and ML service together |
| `npm run seed` | Reset the demo database |
| `npm test` | Run the integration tests |
| `npm run build && npm start` | Production mode: Express serves `client/dist` |

**Environment variables (`.env`)**

| Variable | Default | Notes |
|---|---|---|
| `JWT_SECRET` | none | At least 32 characters; required in production |
| `API_PORT` | `4000` | API port |
| `CORS_ORIGIN` | `http://localhost:5173` | Comma-separated allow-list |
| `ML_URL` | `http://127.0.0.1:5001` | Python ML service |
| `DB_PATH` | `server/data/phishaware.db` | SQLite file |
| `NODE_ENV` | `development` | `production` enforces `JWT_SECRET` |

### 5-minute demo script
1. **Admin → Overview:** the click rate falls and the report rate rises across campaigns.
2. **Employee → Inbox:** open *Action needed: confirm direct-deposit details* and either report it, or click it → fake sign-in → teachable moment.
3. **Employee → Training:** the auto-assigned module and its quiz.
4. **Admin → Campaigns → January Adaptive Simulation:** launch, then view the results by level.
5. **Admin → Pre/Post Comparison, Department Analytics, Project Evaluation.**
6. **Email Analyzer:** try the three sample emails.

---

## 8. Testing

`npm test` runs **14 API integration tests** against a throwaway database. They cover:

- authentication, role-based access and input validation (400s)
- hiding the phishing verdict until the user acts
- the guarantee that **typed credentials are never stored**
- the campaign lifecycle, adaptive level assignment and spear-phishing personalisation
- the pre/post comparison (matched cohort), department analytics and the evaluation dashboard
- the awareness history, the ML fallback, quiz grading and the email analyzer

Results are also written as JUnit XML to `server/data/test-results.xml` and shown on the Project Evaluation page.

---

## 9. API reference

All routes are under `/api`. Admin routes need an admin JWT; `/me` routes need any signed-in user.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/login` · `GET /auth/me` · `GET /health` |
| Campaigns | `GET/POST /admin/campaigns` · `GET/DELETE /admin/campaigns/:id` · `POST /admin/campaigns/:id/{launch,simulate,complete}` |
| People and content | `GET/POST /admin/employees` · `GET /admin/employees/:id` · `GET/POST /admin/templates` · `GET /admin/training` · `POST /admin/training/assign` |
| Analytics | `GET /admin/overview` · `GET /admin/adaptive` · `GET /admin/comparison?before=&after=` · `GET /admin/analytics/departments` · `GET /admin/evaluation` |
| Reports | `GET /admin/reports/employees.csv` · `GET /admin/reports/campaigns.csv` · `GET /admin/audit` |
| Employee | `GET /me/dashboard` · `GET /me/inbox` · `GET /me/inbox/:id` · `POST /me/inbox/:id/{report,delete}` · `GET /me/training` · `GET /me/training/:slug` · `POST /me/training/:slug/quiz` · `GET /me/leaderboard` |
| Tracking (token-based) | `GET /track/:token/open.gif` · `POST /track/:token/{click,submit}` · `GET /track/:token/lesson` |
| Tools | `POST /tools/analyze` · `GET /tools/ml-status` |

---

## 10. Project structure

```
phishaware/
├── client/                       React app (Vite + Tailwind)
│   └── src/
│       ├── pages/admin/          Overview, Campaigns, CampaignDetail, Employees, EmployeeDetail,
│       │                         Templates, Training, Reports, Comparison, Departments, Evaluation
│       ├── pages/employee/       Dashboard, Inbox, Training, Module, Leaderboard
│       ├── pages/shared/         Analyzer
│       └── components/           Layout, UI kit, EmailView, RiskHistory
├── server/                       Express API
│   ├── src/
│   │   ├── routes/               auth, admin, analytics, employee, track, tools
│   │   ├── lib/                  adaptive, auth, content, risk, sim, stats, validate
│   │   ├── db.js · seed.js · index.js
│   └── test/api.test.js
├── ml/                           Flask service (app.py), training (train.py), data/external_test.csv
├── .env.example
├── WORKFLOW.md                   Step-by-step system workflow
└── PROJECT_DESCRIPTION.md        Abstract, objectives and outcomes
```

---

## 11. Limitations and future scope

**Limitations**
- Both ML models are trained on synthetic data, and the external test set is small (50 emails).
- The pre/post comparison is observational, not a randomised trial.
- Emails go to an in-app inbox rather than real mailboxes.
- SQLite suits a single-server deployment.

**Future scope**
- Real SMTP delivery with SPF/DKIM, and Outlook/Gmail report-button add-ins.
- SSO (SAML/OIDC), directory sync and multi-tenant mode.
- Training on public phishing corpora, and transformer models with SHAP explanations.
- Randomised control groups for causal measurement of training impact.
- SMS (smishing), voice (vishing) and QR-code (quishing) simulations.

---

<div align="center">
<sub>Built for authorised, internal security-awareness training only.</sub>
</div>
