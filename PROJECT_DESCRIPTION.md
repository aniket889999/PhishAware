# PhishAware – Employee Phishing Simulator

**Major project · Cybersecurity awareness platform**
Repository: https://github.com/aniket889999/PhishAware

## Abstract
Phishing is one of the most common ways organisations get breached, and it usually succeeds because an employee clicks a fake link or types their password into a fraudulent page. **PhishAware** is a web-based phishing simulation and security-awareness platform. It gives organisations a safe, controlled environment to test and train their employees.

Administrators launch realistic simulated phishing campaigns. The system tracks how each employee responds (opening, clicking, submitting data, or reporting), and a machine-learning model turns that behaviour into an explainable **risk score**. Employees who fall for a simulation immediately see a "teachable moment" page showing the red flags they missed, and are automatically enrolled in targeted micro-training with quizzes.

## Problem statement
- Employees often can't tell real emails from phishing (look-alike domains, urgency, fake login pages).
- Traditional annual training is passive and doesn't change behaviour.
- Organisations don't have a measurable view of their "human risk".

## Objectives
1. Simulate real phishing attacks safely, inside the platform.
2. Measure employee behaviour and calculate per-employee and per-department risk.
3. Deliver training at the moment of failure to change behaviour.
4. Give administrators analytics and audit-ready reports.

## Key features
**Admin dashboard**
- Campaign wizard: choose a template, pick an audience, launch.
- 8 phishing templates (credential harvesting, CEO fraud/BEC, malicious link, malicious attachment) at 3 difficulty levels, plus legitimate decoy emails.
- Live analytics: phish-prone %, report rate, time-to-report, campaign trends, department risk, activity feed.
- Employee risk table with explainable factors and bulk training assignment.
- CSV reports (risk register, campaign performance) and an admin audit log.
- **Adaptive simulations:** each employee gets a Beginner, Intermediate or Advanced (spear-phishing) lure based on their recent performance. Repeated clickers get extra beginner training.
- **Pre/post training comparison** on a matched cohort: click, report and submission rates, training completion and risk score.
- **Department analytics:** comparison, the highest-risk department, training completion, and a monthly click-rate heatmap and trend.
- **Project evaluation dashboard:** dataset, algorithms, precision, recall, F1, ROC-AUC, confusion matrices, ROC curves, test results, limitations and future scope.

**Employee dashboard**
- Simulated mail inbox with a **Report Phish** button.
- Personal risk gauge showing what drives the score, plus an **awareness score** and its history over time.
- The current simulation level and the reason for it.
- 6 training modules with graded quizzes (70% to pass).
- Points, badges and leaderboards (individual and department).
- **Email Analyzer:** paste any email to get an ML phishing probability with explainable indicators (sender domain, urgency, links, sensitive-information requests). It is labelled as a prediction, not a confirmed verdict.

## Technology stack
| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS v4 (Untitled UI design system), Recharts |
| Backend | Node.js, Express.js, JWT auth, bcrypt, Helmet, rate limiting |
| Database | SQLite (Node built-in `node:sqlite`) |
| Machine learning | Python, Flask, scikit-learn, pandas |

## Machine learning
- **Email phishing classifier:** TF-IDF (word 1–2 grams) + logistic regression.
  - Held-out synthetic test set: accuracy 96.4%, precision 95.4%, recall 97.5%, F1 0.96, ROC-AUC 0.97.
  - **Separate hand-written external test set:** accuracy 88%, precision 81%, recall 100%, ROC-AUC 0.99.
  - The drop on the external set is reported honestly as a generalisation limit.
- **Employee risk model:** logistic regression on behavioural features (open, click, submit, report and false-report rates; training completion; quiz average). It outputs a 0–100 score plus each factor's contribution. If the ML service is unavailable, a rule-based model takes over.
- Both models are trained on generated (synthetic) data. They can be retrained on a real phishing-email corpus.

## System workflow
Admin creates campaign → simulation delivered to inboxes → employee reports or clicks → teachable-moment page → training auto-assigned → ML risk score updated → admin reviews analytics → next targeted campaign.
(See `WORKFLOW.md` for the detailed steps and diagrams.)

## Security & ethics
- Simulations go to the in-app inbox only; no real email is sent.
- Simulated login pages **never read or store what the user types**. An automated test checks this.
- Secrets come from environment variables, with no default JWT secret.
- Passwords are hashed with bcrypt. Sessions use JWT (HS256).
- Strict role-based access control with logging of forbidden attempts.
- Schema validation on every write endpoint; a CORS allow-list; rate-limited login.
- Helmet with a strict CSP; parameterised SQL; central error handling with request IDs; an audit log.
- All brands in the templates are fictional.

## Testing
14 automated API integration tests, all passing. They cover:
- authentication and role-based access
- input validation
- hiding the phishing verdict until the user acts
- the guarantee that typed credentials are never stored
- the campaign lifecycle and adaptive level assignment
- spear-phishing personalisation
- the pre/post comparison, department analytics and the evaluation dashboard
- the awareness history, the ML fallback, quiz grading and the email analyzer

Results are exported as JUnit XML and shown on the Project Evaluation page.

## How to run
Requirements: Node.js 22.5+ and Python 3.10+.
```bash
npm install
npm run setup      # installs dependencies and trains the ML models
npm run dev        # opens http://localhost:5173
```
Demo logins: **admin@acme-corp.com / Admin@123** · **aarav.sharma@acme-corp.com / Password@123**

## Expected outcome
A security-aware workforce whose click rate falls over time while its report rate rises. The seeded demo data illustrates this: for the same 24 employees, the click rate falls from 37.5% to 4.2% and the report rate rises from 0% to 50% between the baseline and the latest campaign. This demo data is synthetic, not measured results.

## Future scope
Real SMTP delivery, Outlook/Gmail report-button add-ins, Azure AD / Google Workspace sync and SSO, SMS (smishing) and voice (vishing) simulations, AI-generated templates, randomised control groups to measure training impact causally, training on public phishing corpora, and transformer models with SHAP explanations.
