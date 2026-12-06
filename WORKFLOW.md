# PhishAware — System Workflow

This document describes, step by step, how PhishAware works end to end. Each step names the screen or API that does the work.

---

## Overview: the 8-step cycle

```mermaid
flowchart LR
    A[1. Admin logs in] --> B[2. Creates campaign]
    B --> C[3. Launches simulation]
    C --> D[4. Email lands in employee inbox]
    D --> E{5. Employee action}
    E -->|Reports| F[Positive feedback + points]
    E -->|Clicks link| G[6. Teachable moment page]
    E -->|Ignores| H[Logged as opened / no action]
    G --> I[7. Training auto-assigned]
    F --> J[8. ML risk score updated]
    H --> J
    I --> J
    J --> K[Admin reviews analytics & reports]
    K --> B
```

---

## Step 1: Authentication
1. A user opens the app and signs in with email and password (`POST /api/auth/login`).
2. The server checks the password against its **bcrypt** hash. Login is **rate-limited** to block brute force.
3. The server returns a **JWT** (valid 12 h). The client stores it and sends it on every request.
4. The user's **role** sends them to the right portal: `admin` → Admin Console, `employee` → Employee Portal.

## Step 2: Campaign creation (Admin)
1. Admin → **Campaigns → New campaign** opens a 3-step wizard.
2. **Choose template:** pick from the library (credential harvesting, BEC/CEO fraud, malicious link, malicious attachment). Each template has a difficulty level (1–3) and annotated **red flags**, shown in a preview.
3. **Audience & settings:** target all employees or a single department, and choose whether remedial training is **auto-assigned**.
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

## Step 7: Training
1. When a click or submission happens, the server **auto-assigns** two modules:
   - one matched to the attack type (credential lure → *Passwords & MFA*, BEC → *CEO Fraud*, malicious link → *URL Forensics*, attachment → *Dangerous Attachments*)
   - the *Phishing 101* refresher
2. The employee opens **Training**, reads the sectioned lesson, then takes the **quiz**.
3. Quizzes are graded on the server. **70% or more** marks the module *completed*, and the employee sees an explanation for every question.
4. Completing training earns **points and badges** and **lowers the risk score**.

## Step 8: ML risk scoring
1. For each employee, the API computes behavioural features:
   - open, click, submit and report rates
   - false-report rate
   - training completion
   - quiz average
2. It sends them to the **Python ML service** (`POST /risk`), where a **logistic-regression** model returns:
   - a **risk score from 0 to 100** (the probability of failing a future simulation)
   - each factor's **contribution**, which makes the score explainable
3. The score maps to a level: **Low < 35 ≤ Medium < 55 ≤ High < 72 ≤ Critical**.
4. If the ML service is offline, an equivalent **rule-based model** takes over automatically.

## Step 9: Monitoring and reporting (Admin)
1. **Overview dashboard:**
   - phish-prone % compared with the industry baseline
   - report rate and median time-to-report
   - click-rate improvement over time
   - risk distribution and department risk
   - highest-risk employees and a live activity feed
2. **Campaign detail:** each recipient's outcome, department breakdown and timing. **Complete** closes the campaign.
3. **Employees:** search and filter by risk level, view an employee's factors and history, and **bulk-assign training**.
4. **Reports:** export the **employee risk register** and **campaign performance** as CSV, and view the **audit log** (useful for ISO 27001, SOC 2 and PCI-DSS evidence).

5. **Pre/Post Comparison:** compares the same employees across a baseline and a follow-up campaign, using point-in-time risk snapshots.
6. **Department Analytics:** department comparison, the highest-risk department, and a department × month heatmap.
7. **Project Evaluation:** model metrics on held-out and external test sets, confusion matrices, ROC curves, test results and security status.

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

## Supporting workflow: Email Analyzer
1. The user pastes a suspicious email (sender, subject, body, URL) into **Check an Email**.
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
    S->>D: clicked_at + auto-assign training
    E->>S: Submit quiz
    S->>D: progress = completed
    A->>S: View overview
    S->>M: Behaviour features
    M-->>S: Risk scores + factors
    S-->>A: Dashboard metrics
```
