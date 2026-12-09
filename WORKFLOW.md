# PhishAware — System Workflow

This document describes, step by step, how PhishAware works end to end. Each step names the screen or API that does the work.

---

## Overview: the improvement cycle

**Simulation → behaviour analysis → ML risk assessment → personalised training → performance evaluation → continuous improvement.**

```mermaid
flowchart LR
    A[1. Admin logs in] --> B[2. Creates campaign]
    B --> C[3. Launches simulation]
    C --> D[4. Email lands in employee inbox]
    D --> E{5. Employee action}
    E -->|Reports| F[Positive feedback + points]
    E -->|Clicks link| G[6. Teachable moment page]
    E -->|Ignores| H[Logged as opened / no action]
    G --> I[7. Weakness profile + recommended training]
    F --> J[8. ML risk score updated]
    H --> J
    I --> J
    J --> K[9. Admin reviews analytics, training needs and reports]
    K --> B
```

The exact formulas behind every score are in [docs/SCORING.md](docs/SCORING.md).

---

## Step 1: Authentication
1. A user opens the app and signs in with email and password (`POST /api/auth/login`).
2. The server checks the password against its **bcrypt** hash. Login is **rate-limited** to block brute force.
3. The server returns a **JWT** (valid 12 h). The client stores it and sends it on every request.
4. The user's **role** sends them to the right portal: `admin` → Admin Console, `employee` → Employee Portal.

## Step 2: Campaign creation (Admin)
1. Admin → **Campaigns → New campaign** opens a 3-step wizard.
2. **Choose template:** filter by difficulty (Beginner, Intermediate, Advanced) and pick one of 16 scenarios. They include fake password reset, account verification, account suspension, fake invoice, CEO impersonation, fake job offer, suspicious attachment, prize giveaway and spear-phishing. Each has annotated **red flags**, shown in a preview, and **weakness tags** (links, sender, urgency, authority, attachments, credentials).
3. **Audience & settings:** target **all employees, one department or individually selected employees**. Choose whether remedial training is **auto-assigned** and whether difficulty should **adapt per employee**.
4. **Review & launch:** save as a *draft* or *launch now* (`POST /api/admin/campaigns`). The action is written to the **audit log**.

## Step 3: Simulation delivery
1. On launch, the server finds every target employee.
2. For each one it creates an `emails` row with a **unique random tracking token** and logs a `sent` event.
3. The campaign status changes to **Active**.
4. Delivery is **in-app only**: no real email leaves the system. Each inbox also contains **legitimate decoy emails**, so employees must actually tell real from fake.

## Step 4: Employee receives the email
1. The employee opens **Inbox**, a mail-client view of phishing and legitimate emails.
2. Opening an email records an **`opened`** event.
3. The server **hides the verdict** (phish or safe) and its red flags until the employee acts. There is no way to "cheat" by inspecting the API.

## Step 5: Employee action (three paths)

| Action | What the system records | What the employee sees |
|---|---|---|
| **Report Phish** button | `reported` event, optional reason | "Great catch! +50 points" and the red flags highlighted. If the email was legitimate: "Thanks, this one was safe." |
| **Clicks the link / attachment** | `clicked` event (via `/api/track/:token/click`) | Simulated landing page → Step 6 |
| **Ignores / deletes** | `opened` only, or `deleted` | Nothing. Counted as a neutral outcome. |

## Step 6: Landing page and the teachable moment
1. Depending on the template, the click opens one of three pages:
   - **Credential lure:** a simulated sign-in page.
   - **Attachment lure:** a fake "Protected View – Enable Content" prompt.
   - **Click-only:** goes straight to the lesson.
2. If the employee submits the sign-in form, a **`submitted`** event is recorded. **What they typed is discarded in the browser and is never sent or stored**, and an automated test checks this.
3. The **teachable-moment page** then shows:
   - the email they received, with the spoofed sender and link highlighted
   - each **red flag**, numbered and explained
   - three safe habits: *Pause & inspect · Verify separately · Report it*

## Step 7: Weakness profile and adaptive training
1. When a click or submission happens, the server **auto-assigns** the module for the scenario's main weakness tag. For example, a look-alike sender assigns *Identifying Suspicious Emails*, and a credential submission assigns *Password Security and MFA*. After 2 or more failures, *Introduction to Phishing* is added too.
2. From all of the employee's results, the platform builds a **behaviour profile**: per-tag weaknesses and strengths, plus a reporting weakness when they rarely report.
3. Each open weakness produces a **recommended module with a reason**, e.g. "Clicked 2 of 3 simulations that tested this (most recent: Parcel Delivery Failed, 7 Oct)".
   - The employee sees these on their dashboard with a **Start** button.
   - The admin sees them in **Training → Training needs** and can assign them in one click.
4. Each of the **8 modules** goes objectives → lesson → worked example → warning signs → **quiz**.
5. Quizzes are graded on the server; the correct answers never reach the browser. **70% or more** completes the module, and the best score and attempts are kept.
6. Completing a recommended module marks its weakness as **addressed**: the recommendation disappears, the risk score falls, and points and badges are earned. A new failure re-opens it.

## Step 8: ML risk scoring
1. For each employee, the API computes 8 behavioural features, all 0–1 rates:
   - open, click, submit and report rates
   - false-report rate
   - training completion
   - quiz average
   - click rate over the last 3 simulations
2. It sends them to the **Python ML service** (`POST /risk`), where a **logistic-regression** model returns:
   - a **risk score from 0 to 100**: the probability of clicking at least one of the next 2 simulations
   - each factor's **contribution**, which makes the score explainable
3. The score maps to a level: **Low < 35 ≤ Medium < 55 ≤ High < 72 ≤ Critical**. Employees with no simulations are *Unassessed*; with fewer than 3, the score is *provisional*. **Awareness score = 100 − risk.**
4. If the ML service is offline, an equivalent **rule-based model** takes over automatically.

## Step 9: Monitoring and reporting (Admin)
1. **Overview dashboard** (every number is computed live from the database):
   - total employees, active and completed campaigns
   - average awareness score and high/critical employees
   - click, report and credential-submission rates, and training completion
   - awareness over time and risk distribution per department
   - highest-risk employees and a live activity feed
2. **Campaign detail:** each recipient's outcome, department breakdown and timing. **Complete** closes the campaign.
3. **Employees:** search and filter by risk level. Each employee shows their factors, strengths, weaknesses, recommended training and history. Admins can **edit** employee details (audited) and **bulk-assign training**.
4. **Reports:** five CSV exports (employee risk, campaign performance, department awareness, training completion, before/after comparison).
   - The **audit log** records logins, failed logins, denied access, campaign and employee changes, and training assignments.

5. **Pre/Post Comparison:** compares the same employees across a baseline and a follow-up campaign, using point-in-time risk snapshots.
6. **Department Analytics:** department comparison, the highest-risk department, and a department × month heatmap.
7. **Project Evaluation:**
   - email model comparison (Logistic Regression vs Naive Bayes vs Random Forest)
   - risk-model metrics, confusion matrices and ROC curves
   - a predicted-vs-observed **back-test**
   - test results and security status

## Step 10: Continuous improvement loop
1. Admin finds high-risk departments and individuals.
2. Launches an **adaptive campaign**: each employee's last 4 simulations decide their next level.
   - **Beginner:** simple lures. Employees who clicked at least half of their recent simulations, or recently submitted data, go here.
   - **Intermediate:** fake logins and attachments.
   - **Advanced:** spear-phishing. Employees with no clicks and a report rate of at least 50% go here.
   - Employees with 2 or more failures also get extra beginner training automatically.
3. Employees train and report more → click rate falls and report rate rises.
4. The trend chart shows the improvement, and the cycle repeats every month or quarter.

---

## Supporting workflow: Red-Flag Practice Lab
This is a learning aid, not an email scanner. It fetches nothing and protects no mailbox.
1. The user writes or loads an example email (sender, subject, body, URL) in the **Practice Lab**.
2. The ML service's **TF-IDF + logistic-regression** classifier returns a phishing probability and the words that pushed it up.
3. Rule-based checks find red flags: look-alike domains, urgency, credential requests, IP-address links, subdomain tricks, risky attachments.
4. The two are blended into one verdict: **Likely phishing / Suspicious / Likely safe**.

## Data flow summary

```mermaid
sequenceDiagram
    participant A as Admin (React)
    participant S as Express API
    participant D as SQLite
    participant E as Employee (React)
    participant M as ML Service (Flask)
    A->>S: Create & launch campaign
    S->>D: Insert emails (one token each) + events
    E->>S: Open inbox / open email
    S->>D: opened_at
    E->>S: Click link (token)
    S->>D: clicked_at + auto-assign module for the weakness tag
    E->>S: Open dashboard
    S-->>E: Profile: weaknesses, strengths, recommended modules + reasons
    E->>S: Submit quiz
    S->>D: progress = completed
    A->>S: View overview
    S->>M: Behaviour features
    M-->>S: Risk scores + factors
    S-->>A: Dashboard metrics
```
