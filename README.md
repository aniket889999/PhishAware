<div align="center">

# 🛡️ PhishAware

### Employee Phishing Simulation & Security Awareness Platform

Run safe, internal phishing simulations, find out *why* each employee is vulnerable, and give them the training that fixes their specific weakness.

![React](https://img.shields.io/badge/React-18-61dafb?logo=react&logoColor=white)
![Node](https://img.shields.io/badge/Node.js-22.9%2B-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003b57?logo=sqlite&logoColor=white)
![Python](https://img.shields.io/badge/Python-Flask%20%2B%20scikit--learn-3776ab?logo=python&logoColor=white)
![Tests](https://img.shields.io/badge/tests-23%20API%20%2B%208%20ML%20passing-12b76a)
![Windows](https://img.shields.io/badge/runs%20on-Windows%2011%20%7C%20macOS%20%7C%20Linux-0078d4)

</div>

---

## Table of contents
1. [What is PhishAware?](#1-what-is-phishaware)
2. [Quick start (Windows 11 PowerShell)](#2-quick-start-windows-11-powershell)
3. [Quick start (macOS / Linux)](#3-quick-start-macos--linux)
4. [Key features](#4-key-features)
5. [How scores and recommendations work](#5-how-scores-and-recommendations-work)
6. [Machine learning and evaluation](#6-machine-learning-and-evaluation)
7. [Security](#7-security)
8. [Testing](#8-testing)
9. [Architecture and API](#9-architecture-and-api)
10. [Project structure](#10-project-structure)
11. [Workflow demo videos](#11-workflow-demo-videos)
12. [Improvements in this version](#12-improvements-in-this-version)
13. [Limitations and future scope](#13-limitations-and-future-scope)

Further documents: [WORKFLOW.md](WORKFLOW.md) · [PROJECT_DESCRIPTION.md](PROJECT_DESCRIPTION.md) · [docs/SCORING.md](docs/SCORING.md) · [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md)

---

## 1. What is PhishAware?

Most breaches start with a person clicking a phishing link. PhishAware is a **security-awareness training platform**. It is not an email filter, URL scanner or antivirus. It runs one continuous loop:

```
Phishing simulation → Behaviour analysis → ML risk assessment → Personalised training
        ↑                                                              ↓
Continuous improvement  ←──────────────  Performance evaluation  ←─────┘
```

| Admin console (security team) | Employee portal (staff) |
|---|---|
| Campaigns targeting everyone, a department or selected employees, at a chosen difficulty | Simulated inbox with a **Report Phish** button |
| Explainable risk score, strengths and weaknesses for every employee | Personal awareness score, risk level and progress chart |
| **Training needs** per module, with one-click assignment | **Recommended training** with the reason it was chosen |
| Pre/post comparison, department analytics, evaluation dashboard | Eight training modules with server-graded quizzes |
| Five CSV reports and an audit log | Mistake explanations, points, badges and tips |

> **Ethics by design**
> - Simulations are delivered only to the in-app inbox. **No real email is ever sent.**
> - Simulated sign-in pages **never read or transmit what the user types**. Only the event "form submitted" is recorded, and an automated test checks this.
> - Every brand and domain in the scenarios is fictional (`acme-corp.com`, `brightline-supplies-invoices.com`, …).
> - The red flags are revealed only after the employee acts.
> - Risk scores are used to target training, never to discipline staff.

---

## 2. Quick start (Windows 11 PowerShell)

### Install the prerequisites (once)
1. **Node.js 22.9 or newer.** Use the LTS installer from <https://nodejs.org/> (Node 22 LTS or 24 LTS both work).
2. **Python 3.10 or newer** from <https://www.python.org/downloads/>. On the first installer screen, tick **"Add python.exe to PATH"**.
3. **Git** from <https://git-scm.com/download/win> (only needed for cloning).

Close and reopen PowerShell, then check the versions:

```powershell
node --version     # v22.9.0 or newer
python --version   # Python 3.10 or newer   (or: py -3 --version)
```

### Install and run
```powershell
git clone https://github.com/aniket889999/PhishAware.git
cd PhishAware
npm run setup
Copy-Item .env.example .env
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(32).toString('hex'))" | Add-Content .env
npm run dev
```

`npm run setup` installs the server, client and Python dependencies, then trains the ML models (about 30 seconds). `npm run dev` starts three processes: the API on :4000, the web app on :5173 and the ML service on :5001.

Open **http://localhost:5173** and use the demo buttons on the sign-in page:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@acme-corp.com` | `Admin@123` |
| Employee | `aarav.sharma@acme-corp.com` | `Password@123` |

All 24 demo employees use `Password@123` (for example `riya.verma@acme-corp.com`). These are demo credentials only.

### Troubleshooting on Windows
| Problem | Fix |
|---|---|
| `npm` scripts are blocked ("running scripts is disabled") | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` and reopen PowerShell |
| "Python 3.10 or newer was not found" | Reinstall Python with **Add to PATH** ticked, then open a new terminal. The scripts try `py -3`, `python` and `python3` |
| `pip` fails building scikit-learn | Update pip: `py -3 -m pip install --upgrade pip`, then rerun `npm run setup` |
| Port already in use | Close the other program, or set `API_PORT` in `.env` (the ML port is fixed at 5001) |
| ML service shows "offline" | The app still works using the documented rule-based fallback. Run `npm run train` to retrain the models, then restart |

### Everyday commands
| Command | Purpose |
|---|---|
| `npm run doctor` | Check Node, Python, packages, models, `.env` and ports, with a fix for each problem |
| `npm run dev` | API + web + ML with auto-reload |
| `npm run seed` | Reset the demo database (deletes all local data) |
| `npm run train` | Retrain the ML models and rewrite `ml/models/metrics.json` |
| `npm test` | API integration tests + ML unit tests |
| `npm run build` then `npm start` | Production mode: Express serves the built client on :4000 |

### Environment variables (`.env`)
| Variable | Default | Notes |
|---|---|---|
| `JWT_SECRET` | none | 32+ characters. Required when `NODE_ENV=production`; in development a random per-process secret is used |
| `API_PORT` | `4000` | API port |
| `CORS_ORIGIN` | `http://localhost:5173` | Comma-separated allow-list |
| `ML_URL` | `http://127.0.0.1:5001` | Python ML service |
| `DB_PATH` | `server/data/phishaware.db` | SQLite file |
| `NODE_ENV` | `development` | `production` enforces `JWT_SECRET` |

---

## 3. Quick start (macOS / Linux)

```bash
git clone https://github.com/aniket889999/PhishAware.git
cd PhishAware
npm run setup
cp .env.example .env
echo "JWT_SECRET=$(openssl rand -hex 32)" >> .env
npm run dev
```

---

## 4. Key features

### 🎯 Campaigns and scenarios
- **16 phishing scenarios** across three difficulty levels, plus **6 legitimate decoys** so over-reporting is measured too:

  | Scenario | Level | Tests |
  |---|---|---|
  | Password expiry, mailbox full, parcel delivery, account verification, prize giveaway | Beginner | links, urgency, sender, credentials |
  | Shared document, voicemail, unusual sign-in alert, HR policy attachment, account suspension, unpaid invoice (.zip), job offer | Intermediate | links, credentials, attachments, urgency |
  | CEO gift-card request, payroll bank details, spear-phishing budget review and IT ticket | Advanced | authority, sender, personalised lures |

- **Campaign wizard:** filter templates by difficulty, then preview the email with its red flags. Next, target **all employees, one department or individually selected employees**, review and launch.
- **Adaptive mode:** each employee gets a scenario at their own level, based on their last 4 simulations.
- **Tracking:** opened, clicked, submitted (event only), reported, false reports on legitimate email, and time to report.
- **Teachable moment** after a click: a fake sign-in page, an "Enable Content" attachment trap or a click-only page. Each ends by showing the exact red flags that were missed.

### 🧠 Behaviour profile and adaptive training (the core of the project)
Every scenario is tagged with the weaknesses it tests. Each employee's own results produce:

| Weakness detected | Example evidence | Recommended module |
|---|---|---|
| Clicks suspicious links | "Clicked 2 of 3 simulations that tested this" | Suspicious Links and Fake Websites |
| Trusts fake senders | Clicked look-alike-domain emails | Identifying Suspicious Emails |
| Falls for urgency or threats | Clicked "expires in 2 hours" lures | Social Engineering Awareness |
| Follows fake executives | Clicked the CEO gift-card request | Business Email Compromise |
| Opens suspicious attachments | Opened the .zip invoice | Dangerous Attachments |
| Enters credentials | Submitted a simulated sign-in page | Password Security and MFA |
| Does not report phishing | Reported under a third of the phishing they did not click | Safe Browsing and Reporting Practices |

- **Employees** see their recommendations with the reason and a Start button, plus their strengths and areas to improve, and an explanation of every mistake.
- **Admins** see a **Training needs** table (which employees need which module and why) and can assign all recommendations in one click.
- Passing the module quiz marks the weakness as *addressed*. The recommendation disappears and the risk score updates. A new failure re-opens it.

### 🎓 Eight training modules
1. Introduction to Phishing
2. Identifying Suspicious Emails
3. Password Security and MFA
4. Social Engineering Awareness
5. Suspicious Links and Fake Websites
6. Dangerous Attachments
7. Business Email Compromise
8. Safe Browsing and Reporting Practices

Each module has learning objectives, explanations, a worked example, warning signs and a quiz. **Quizzes are graded on the server**: the correct answers are never sent to the browser, and a module is completed only with a score of 70% or more. Attempts and the best score are stored.

### 📊 Analytics and reports
- **Overview KPIs**, all computed live from the database:
  - employees, active and completed campaigns
  - average awareness score, high/critical employees
  - click, report and credential-submission rates, training completion
  - awareness over time and risk distribution per department
- **Pre/Post Comparison:** baseline vs follow-up campaign for the **same employees** (a matched cohort). This separates real improvement from a change in who took part.
- **Department Analytics:** comparison, heatmap, trend and ranking.
- **Project Evaluation:** model comparison, metrics, confusion matrices, ROC curves, a predicted-vs-observed back-test, test results, security controls and limitations.
- **CSV reports:** employee risk, campaign performance, department awareness, training completion and before/after comparison. All have formula-injection protection.
- **Audit log** records: logins, failed logins, denied access, campaign create/launch/complete/delete, employee create/update, template create and training assignments.

### 🧪 Red-Flag Practice Lab
A learning exercise in which employees write or load an example email and see which red flags the model and rules highlight. It is clearly labelled as a training aid, **not** an email scanner. It does not fetch URLs or protect any mailbox.

---

## 5. How scores and recommendations work

Full formulas are in [docs/SCORING.md](docs/SCORING.md). In short:

- **Risk score** (0–100) = 100 × P(employee clicks at least one of their next 2 simulations). It comes from the ML model, or from the documented fallback formula when the ML service is offline.
- **Awareness score** = 100 − risk score.
- **Risk level:** Low < 35 ≤ Medium < 55 ≤ High < 72 ≤ Critical.
  - No simulations yet → **Unassessed**.
  - Fewer than 3 simulations → marked **provisional**.
- **Weakness:** at least one failure on a tag, and either half or more of that tag's simulations failed or one of the 2 most recent simulations failed. **Strength:** 2 or more simulations on a tag with no failures.

---

## 6. Machine learning and evaluation

All numbers below are produced by `npm run train` and stored in `ml/models/metrics.json`. They are shown unchanged on the Project Evaluation page.

### Email phishing classifier (used by the Practice Lab)
- **Features and data:** TF-IDF (word 1–2 grams) on **2,240 synthetic emails** generated by `ml/train.py`, including hard cases and 4% label noise. Split 75/25 stratified.
- **External set:** `ml/data/external_test.csv`, **50 hand-written emails** in a different style. It is never used for training.

| Model (same features, same split) | Test accuracy | Test F1 | Test ROC-AUC | External accuracy | External F1 |
|---|---|---|---|---|---|
| **Logistic Regression (deployed)** | 96.4% | 96.4% | 96.7% | 88.0% | 89.3% |
| Multinomial Naive Bayes | 87.3% | 85.9% | 96.5% | 90.0% | 90.6% |
| Random Forest (300 trees) | 95.5% | 95.5% | 96.1% | 82.0% | 80.0% |

Logistic Regression is deployed because each word's weight can be shown to the learner. With only 50 external emails, a difference of a few points is not meaningful. 5-fold cross-validated F1 for the deployed model is 0.959 ± 0.009.

**Public dataset:** none is bundled. To use one, save it as `ml/data/emails.csv` with columns `text,label` (1 = phishing) and run `npm run train`. Record its source in your report.

### Employee risk model
- **Target:** employee clicks at least one of their next 2 phishing simulations.
- **Features (8, all 0–1 rates):** open, click, submit and report rates, false-report rate, training completion, quiz average, and click rate over the **last 3 simulations**.
- **Leakage control:** features summarise past simulations only. The label is drawn from 2 future simulations that no feature can see.
- **Data:** 4,000 **synthetic** employees from a latent-susceptibility model, split 75/25.
- **Test results (n = 1,000):** accuracy 69.4%, precision 58.7%, recall 38.3%, F1 46.3%, **ROC-AUC 0.695**.
- **Back-test on the demo database:** each employee is scored *before* the last two campaigns, and the score is compared with what they then did. On the seeded demo data this gives an ROC-AUC of about 0.5 (chance level). This is expected, because the seed script generates clicks with its own random model, not the trained one. The figure is shown as measured, and the page says the model must be validated on real campaign history.

---

## 7. Security

| Control | Implementation |
|---|---|
| Secrets | `.env` (gitignored). No default JWT secret; production refuses to start without one |
| Authentication | JWT HS256, 12-hour expiry; login rate-limited; failure timing equalised |
| Passwords | bcrypt. Simulated sign-in pages never transmit typed input (tested) |
| Authorisation | Role-based: admin routes require the admin role. Denied attempts go to the audit log |
| Validation | Schema validation (type, length, enum, pattern, integer arrays) on every write endpoint |
| SQL | Parameterised queries everywhere; additive migrations that keep existing data |
| Browser | CORS allow-list; helmet with a strict Content-Security-Policy and `frame-ancestors 'none'` |
| Privacy | Employees see only their own data. Verdicts are revealed only after acting |
| Errors | Central error handler (no stack traces leak), request IDs on every response |

---

## 8. Testing

```powershell
npm test            # runs both suites below
npm run test:api    # 24 API integration tests (Node test runner, throwaway database, ML offline → tests the fallback)
npm run test:ml     # 8 ML unit tests (Python unittest)
```

**API tests cover:**
- auth, role-based access and validation
- the verdict staying hidden until the employee acts, and the guarantee that typed credentials are never stored
- the campaign lifecycle, **individual targeting**, adaptive levels and spear-phishing personalisation
- **8 modules with server-side grading and no completion without passing**
- **weakness-based recommendations**, assigning recommended training (idempotent)
- **all CSV reports** and their **formula-injection guard**, **audit of employee edits and denied access**
- overview KPIs, the comparison and the back-test

**ML tests cover:**
- the service endpoints, and that score ordering makes sense
- consistency of the metrics report and the target
- no label leakage
- the evaluation maths on a known case

JUnit results are written to `server/data/test-results.xml` and shown on the Project Evaluation page.

---

## 9. Architecture and API

```
┌──────────────────────┐  /api + JWT  ┌─────────────────────────────┐  HTTP  ┌──────────────────────────┐
│ React 18 + Vite 5    │ ───────────▶ │ Node.js 22 + Express 5      │ ─────▶ │ Python Flask ML service  │
│ Tailwind v4,Recharts │ ◀─────────── │ node:sqlite (WAL)           │ ◀───── │ email classifier + risk  │
└──────────────────────┘              │ rule-based fallback for ML  │        └──────────────────────────┘
      client/ :5173                   └─────────────────────────────┘               ml/ :5001
                                              server/ :4000
```

| Area | Endpoints (all under `/api`) |
|---|---|
| Auth | `POST /auth/login` · `GET /auth/me` · `GET /health` |
| Campaigns | `GET/POST /admin/campaigns` (body accepts `target_department` **or** `target_user_ids`) · `GET/DELETE /admin/campaigns/:id` · `POST /admin/campaigns/:id/{launch,simulate,complete}` |
| People | `GET/POST /admin/employees` · `GET/PATCH /admin/employees/:id` (includes the weakness profile) |
| Training | `GET /admin/training` · `GET /admin/training-needs` · `POST /admin/training/assign` · `POST /admin/training/assign-recommended` |
| Analytics | `GET /admin/overview` · `/admin/adaptive` · `/admin/comparison` · `/admin/analytics/departments` · `/admin/evaluation` |
| Reports | `GET /admin/reports/{employees,campaigns,departments,training,comparison}.csv` · `GET /admin/audit` |
| Employee | `GET /me/dashboard` (includes profile and recommendations) · `/me/inbox[/:id]` · `POST /me/inbox/:id/{report,delete}` · `GET /me/training[/:slug]` · `POST /me/training/:slug/quiz` · `GET /me/leaderboard` |
| Tracking | `GET /track/:token/open.gif` · `POST /track/:token/{click,submit}` · `GET /track/:token/lesson` |
| Practice Lab | `POST /tools/analyze` · `GET /tools/ml-status` |

---

## 10. Project structure

```
phishaware/
├── client/src/
│   ├── pages/admin/      Overview, Campaigns, CampaignDetail, Employees, EmployeeDetail, Templates,
│   │                     Training (needs), Reports, Comparison, Departments, Evaluation
│   ├── pages/employee/   Dashboard, Inbox, Training, Module, Leaderboard
│   ├── pages/shared/     Analyzer (Red-Flag Practice Lab)
│   └── components/       Layout, UI kit, EmailView, RiskHistory
├── server/
│   ├── src/routes/       auth, admin, analytics, employee, track, tools
│   ├── src/lib/          profile (weaknesses + recommendations), risk, adaptive, sim, content, stats, validate, auth
│   ├── src/db.js         schema + additive migrations
│   ├── src/seed.js       demo organisation + content sync
│   └── test/api.test.js
├── ml/                   app.py (Flask), train.py, data/external_test.csv, tests/test_ml.py
├── scripts/              py.mjs (cross-platform Python launcher), check-node.mjs
├── docs/                 SCORING.md, DEMO_GUIDE.md, recordings/
└── .env.example
```

---

## 11. Workflow demo videos

Recordings are in [`docs/recordings/`](docs/recordings). They show the previous version of the interface; the workflows are unchanged. This version adds the recommendation cards, training needs view, new KPIs and model comparison.

| # | Video | What it shows |
|---|---|---|
| 1 | [`01-login-and-admin-overview.mp4`](docs/recordings/01-login-and-admin-overview.mp4) | Role-based login and the risk dashboard |
| 2 | [`02-create-and-launch-campaign.mp4`](docs/recordings/02-create-and-launch-campaign.mp4) | Campaign wizard → launch → results → complete |
| 3 | [`03-employee-reports-phish.mp4`](docs/recordings/03-employee-reports-phish.mp4) | Employee inspects and reports a phish |
| 4 | [`04-employee-clicks-and-trains.mp4`](docs/recordings/04-employee-clicks-and-trains.mp4) | Click → teachable moment → module and quiz |
| 5 | [`05-adaptive-simulation.mp4`](docs/recordings/05-adaptive-simulation.mp4) | Per-employee levels and the adaptive launch |
| 6 | [`06-risk-scoring-and-training-assignment.mp4`](docs/recordings/06-risk-scoring-and-training-assignment.mp4) | Explainable risk and training assignment |
| 7 | [`07-pre-post-and-department-analytics.mp4`](docs/recordings/07-pre-post-and-department-analytics.mp4) | Training impact, heatmap and reports |
| 8 | [`08-project-evaluation.mp4`](docs/recordings/08-project-evaluation.mp4) | Metrics, confusion matrices, ROC curves, tests |
| 9 | [`09-email-analyzer.mp4`](docs/recordings/09-email-analyzer.mp4) | Practice Lab (then called Email Analyzer) |

---

## 12. Improvements in this version

- **Adaptive training engine:**
  - weakness tags on every scenario, and a per-employee strengths and weaknesses profile
  - recommendations with reasons, a Training needs view and one-click assignment
  - completion closes the weakness
- **Two new modules**, bringing the total to 8: Identifying Suspicious Emails and Social Engineering Awareness. All modules now have objectives, a worked example and warning signs.
- **Five new scenarios** (account verification, account suspension, unpaid invoice, job offer, prize giveaway) and **two new legitimate decoys**.
- **Campaigns:** individual employee targeting and a difficulty filter in the wizard.
- **Admin overview KPIs:** completed campaigns, average awareness, high-risk count, credential submissions and training completion, plus an awareness-over-time chart and risk distribution per department.
- **Employee dashboard:** recommended training, strengths and weaknesses, a "why it was risky" explanation for each mistake, and completed modules with scores.
- **ML:**
  - a consistent target across code, metrics and UI
  - a new recent-behaviour feature
  - a comparison with Naive Bayes and Random Forest
  - a corrected coefficient label
  - provisional scores for short histories
  - a predicted-vs-observed back-test
- **Reports and audit:**
  - department, training and before/after CSVs
  - employee editing
  - audit entries for employee updates, recommended assignments and denied access
- **Practice Lab:** the Email Analyzer is reframed as a learning aid, not a scanner.
- **Windows 11 support:**
  - a cross-platform Python launcher and Node version check
  - PowerShell instructions and troubleshooting
- **Tests:** API tests grew from 14 to 23, and 8 Python ML tests were added.
- **Upgrades** of existing databases are additive. Built-in content syncs on start without touching user data.

---

## 13. Limitations and future scope

**Limitations**
- Both ML models are trained on synthetic data. The external email set is small (50), and the risk model has not been validated on real employees.
- The pre/post comparison is observational, not a randomised trial.
- Emails go to an in-app inbox, so real mail-client cues (banners, link previews) are not reproduced.
- Weakness detection needs several simulations per employee before it is reliable.
- SQLite suits a single-server deployment.

**Future scope**
- SSO (SAML/OIDC) and directory sync for real organisations.
- Retraining on a public phishing corpus, and on real (consented, anonymised) campaign outcomes.
- Randomised control groups to measure training impact causally.
- Scheduled recurring campaigns.

---

<div align="center">
<sub>Built for authorised, internal security-awareness training only. Four-member third-year EDI project.</sub>
</div>
