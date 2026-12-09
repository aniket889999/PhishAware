# EDI demonstration guide (about 12 minutes)

## Before the demo
```powershell
npm run seed     # clean demo organisation
npm run dev      # API :4000 · web :5173 · ML :5001
```

- Open http://localhost:5173 in two browser windows: a normal one for the **admin** and a private one for an **employee**.
- Check that the overview shows **ML engine online**. If it shows offline, the fallback still works, so say so and move on.

| Role | Email | Password |
|---|---|---|
| Admin | admin@acme-corp.com | Admin@123 |
| Employee | aarav.sharma@acme-corp.com | Password@123 |

## Suggested split for four members
| Member | Part |
|---|---|
| 1 | Problem, ethics and architecture (slides), then steps 1–2 |
| 2 | Steps 3–4: the employee experience |
| 3 | Steps 5–6: adaptive training and modules |
| 4 | Steps 7–8: analytics, ML evaluation, testing and limitations |

## Script

1. **Admin → Overview.**
   - Every KPI is computed live from the database: employees, active and completed campaigns, average awareness, high-risk employees, click/report/submission rates and training completion.
   - Point to the **awareness-over-time** line and the **department risk distribution**.
2. **Admin → Campaigns → New campaign.**
   - Filter by **Advanced**, pick *Spear: IT Ticket Follow-up* and show the red-flag preview.
   - Choose **Selected employees**, tick two people and launch.
   - Open the campaign and press **Simulate responses** to fill it with realistic behaviour.
3. **Employee → Inbox.**
   - Open *Action needed: confirm direct-deposit details*.
   - Hover the link to show the look-alike domain, then press **Report Phish**. The red flags appear only now.
4. **Employee → Inbox → another phish → click it.**
   - The fake sign-in page opens; type anything and submit.
   - Explain that the platform records only that a submission happened, never the text.
   - The teachable moment lists the red flags that were missed.
5. **Employee → Dashboard.**
   - **Recommended training for you:** every card says *why* it was chosen, e.g. "Clicked 1 of 2 simulations that tested this".
   - **Strengths and areas to improve.**
   - Open **Why it was risky** on a mistake.
6. **Employee → press Start on a recommendation.**
   - Walk through objectives → content → example → warning signs → quiz.
   - Pass with 70% or more and return to the dashboard: the recommendation is gone and the weakness is marked addressed.
7. **Admin → Training.**
   - The **Training needs** table shows which employees need which module; hover a name to see the reason.
   - Press **Assign all recommended**.
   - Then **Admin → Employees → open someone:** the weaknesses, strengths and recommendations come from their own results.
8. **Admin → Pre/Post Comparison, then Project Evaluation.**
   - The comparison uses a matched cohort.
   - **Model comparison:** Logistic Regression vs Naive Bayes vs Random Forest.
   - The back-test is labelled as demo data and reported honestly.
   - Then show the test results, security controls and limitations.
   - Finish on **Reports**: download the department or before/after CSV and show the audit log.

## Likely questions
- **Is the data real?**
  No. The organisation and its behaviour are seeded demo data, and the ML training data is synthetic. Everything is labelled in the UI, and no metric is hand-written.
- **Why Logistic Regression?**
  It is explainable: each word's or behaviour's contribution can be shown to the learner and the admin. Its accuracy is comparable to the alternatives on our data.
- **What if the ML service crashes?**
  A documented rule-based model over the same features takes over automatically. `npm run test:api` runs entirely in that mode.
- **Is it safe?**
  - Everything is internal: no real email is sent, all brands are fictional, and no passwords are captured.
  - Scores guide training, not discipline.
