# PhishAware – Employee Phishing Simulation & Adaptive Awareness Training

**Third-year EDI project (4 members) · Cybersecurity awareness platform**
Repository: https://github.com/aniket889999/PhishAware

## Abstract
Phishing is one of the most common ways organisations are breached. It usually succeeds because an employee clicks a fake link or types their password into a fraudulent page.

**PhishAware** is a web platform that runs safe, internal phishing simulations and analyses how each employee responds. It then works out *why* that employee is vulnerable and gives them the training that targets that weakness.

- The platform follows one loop: **simulation → behaviour analysis → ML risk assessment → personalised training → performance evaluation → continuous improvement**.
- PhishAware is a training platform. It is not an email filter, URL scanner, threat detector or antivirus.

## Problem statement
- Employees often cannot tell real emails from phishing (look-alike domains, urgency, fake login pages, impersonated executives).
- Generic annual training treats everyone the same and does not change behaviour.
- Organisations lack a measurable, explainable view of their human risk, and of whether training actually helps.

## Objectives
1. Simulate realistic phishing attacks safely and only inside the platform.
2. Track behaviour (opened, clicked, submitted, reported) and compute an explainable risk and awareness score.
3. Identify each employee's specific weaknesses and recommend the matching training, with a reason.
4. Measure improvement on a matched cohort, and report it per employee and per department.
5. Evaluate the ML models honestly and document their limitations.

## Key features
**Admin console**
- **Campaign wizard:**
  - 16 phishing scenarios at 3 difficulty levels, plus 6 legitimate decoys.
  - Scenarios include fake password reset, account verification, suspension, invoice, CEO impersonation, job offer, attachment, prize, and spear-phishing.
  - Filter by difficulty, preview with red flags, target **all, a department or selected employees**, and use optional adaptive difficulty per employee.
- **Overview:** every KPI comes from the database:
  - employees, active and completed campaigns
  - average awareness, high-risk employees
  - click, report and submission rates, training completion
  - awareness over time and department risk distribution
- **Employee profile:** risk factors, strengths, weaknesses, recommended training with reasons, history; admins can edit details.
- **Training needs:** which employees need which module and why, with one-click assignment.
- **Analytics:** pre/post comparison on a matched cohort, department analytics with a heatmap, and a project evaluation dashboard.
- **Reports:** five CSV exports and an audit log (logins, failed logins, denied access, campaign, employee and training actions).

**Employee portal**
- A simulated inbox with a Report Phish button; a teachable-moment page after a click.
- A dashboard showing:
  - awareness and risk score, an improvement chart and the simulation level
  - **recommended training with the reason**, strengths and areas to improve
  - an explanation of each mistake, completed modules with scores, points, badges and tips
- **Eight modules:**
  1. Introduction to Phishing
  2. Identifying Suspicious Emails
  3. Password Security and MFA
  4. Social Engineering Awareness
  5. Suspicious Links and Fake Websites
  6. Dangerous Attachments
  7. Business Email Compromise
  8. Safe Browsing and Reporting Practices

  Each has objectives, a lesson, an example, warning signs and a server-graded quiz (70% to pass).
- **Red-Flag Practice Lab:** a learning aid that highlights red flags in example emails. It is not a scanner.

## Adaptive training (the core contribution)
Every scenario is tagged with the weaknesses it tests: links, sender, urgency, authority, attachments or credentials. A missing report counts as a reporting weakness.

- An employee's own results decide which tags are weaknesses and which are strengths.
- Each weakness maps to one module, which is recommended with a reason, e.g. "Clicked 2 of 3 simulations that tested this".
- Passing that module marks the weakness as addressed and lowers the risk score. A new failure re-opens it.
- The exact rules are in `docs/SCORING.md`.

## Technology stack
| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, Tailwind CSS v4, Recharts, lucide-react |
| Backend | Node.js 22.9+, Express 5, JWT, bcrypt, helmet, express-rate-limit |
| Database | SQLite (Node built-in `node:sqlite`) with additive migrations |
| Machine learning | Python 3.10+, Flask, scikit-learn, pandas, numpy |

## Machine learning (all figures from `ml/models/metrics.json`)
**Email classifier (Practice Lab):** TF-IDF + Logistic Regression, compared with Multinomial Naive Bayes and Random Forest on the same split.

| Model | Synthetic test accuracy / F1 | External (50 hand-written) accuracy / F1 |
|---|---|---|
| Logistic Regression (deployed) | 96.4% / 96.4% | 88.0% / 89.3% |
| Multinomial Naive Bayes | 87.3% / 85.9% | 90.0% / 90.6% |
| Random Forest | 95.5% / 95.5% | 82.0% / 80.0% |

**Employee risk model:**
- Logistic Regression on 8 behavioural features, including recent click rate.
- **Target:** clicks at least one of the next 2 simulations. **Score:** 100 × probability.
- **Test results:** accuracy 69.4%, F1 0.46, ROC-AUC 0.695, on synthetic employees.
- A documented rule-based fallback is used if the ML service is offline.
- A predicted-vs-observed back-test on the demo database is shown on the evaluation page. It is near chance level (≈ 0.5 AUC), because the demo behaviour is randomly generated. It is reported as is.

**Data honesty:**
- Training data is synthetic and the external set is hand-written; both are labelled in the UI.
- No public corpus is bundled. One can be dropped in as `ml/data/emails.csv`.

## Security & ethics
- In-app delivery only, so no real email is sent. All brands are fictional.
- Simulated login pages never read or store typed input (automated test).
- No default JWT secret; bcrypt passwords; role-based access with denied attempts audited.
- Schema validation; parameterised SQL; CORS allow-list; helmet CSP; rate-limited login; CSV injection guard.
- Employees see only their own data; scores guide training, not discipline.

## Testing
- `npm test` runs **23 API integration tests** (throwaway database, ML offline so the fallback is exercised) and **8 Python ML unit tests**. All pass.
- The app was also checked end to end in a browser, on a fresh database and on an upgraded database from the previous version.

## How to run (Windows 11 PowerShell)
```powershell
npm run setup
Copy-Item .env.example .env
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(32).toString('hex'))" | Add-Content .env
npm run dev        # then open http://localhost:5173
```
Demo logins: **admin@acme-corp.com / Admin@123** · **aarav.sharma@acme-corp.com / Password@123**. See `README.md` for prerequisites and troubleshooting, and `docs/DEMO_GUIDE.md` for the presentation script.

## Expected outcome
A workforce whose click rate falls and report rate rises over time, with training aimed at each person's actual weakness.

On the seeded demo data, the same 24 employees compare as follows between the baseline and the latest completed campaign:

| Measure | Baseline | Latest campaign |
|---|---|---|
| Click rate | 37.5% | 4.2% |
| Report rate | 0% | 45.8% |

These are demo data, not measured results.

## Limitations and future scope
**Limitations**
- Synthetic training data and a small external set.
- The risk model has not been validated on real employees.
- The comparison is observational.
- The in-app inbox does not reproduce real mail-client cues.
- SQLite suits a single-server deployment.

**Future scope**
- SSO and directory sync.
- Retraining on a public corpus and on consented real outcomes.
- Randomised control groups.
- Scheduled recurring campaigns.
