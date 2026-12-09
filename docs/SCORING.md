# How PhishAware calculates scores

Every number in the product comes from these rules. The code references are given so each rule can be checked.

## 1. Tracked behaviour

For each delivered simulation (`emails` table), the platform stores timestamps for **opened**, **clicked**, **submitted** and **reported**.

- **Submitted** means the simulated form was sent. **What the person typed is never read or stored.**
- A simulation is **resolved** once the employee has acted on it or its campaign has been completed. Open simulations do not count as successes.

## 2. Behavioural features (`server/src/lib/risk.js → behaviourFeatures`)

All features are rates between 0 and 1. They are computed only from simulations sent before the moment being scored, so a score can be reconstructed "as of" any past date.

| Feature | Formula |
|---|---|
| `open_rate` | opened phishing ÷ phishing received |
| `click_rate` | clicked phishing ÷ phishing received |
| `submit_rate` | submitted phishing ÷ phishing received |
| `report_rate` | reported phishing ÷ phishing received |
| `false_report_rate` | reported legitimate ÷ legitimate received |
| `training_completion` | completed modules ÷ assigned modules |
| `quiz_avg` | average best quiz score of completed modules ÷ 100 |
| `recent_click_rate` | clicks ÷ count over the employee's last (up to) 3 phishing simulations |

## 3. Risk score and awareness score

**Target:** P(the employee clicks at least one of their next 2 phishing simulations).

- **ML service (primary):** a logistic regression trained by `ml/train.py`.
  - risk = round(100 × p), clipped to 1–99.
  - Each factor's contribution is its coefficient × its value (log-odds).
- **Rule-based fallback** (used when the ML service is unreachable). These are hand-set weights with the same sign as the trained model, so they are not learned:

  ```
  z = −0.6 + 3.2·click_rate + 3.6·submit_rate + 0.4·open_rate − 2.8·report_rate
           − 1.3·training_completion − 0.9·quiz_avg − 0.2·false_report_rate + 1.5·recent_click_rate
  risk = round(100 / (1 + e^(−z)))
  ```

- **Awareness score** = 100 − risk score (higher is better).

| Risk score | Level |
|---|---|
| no simulations | Unassessed (shown as 50, excluded from averages) |
| < 35 | Low |
| 35 – 54 | Medium |
| 55 – 71 | High |
| ≥ 72 | Critical |

With fewer than **3** simulations, the score is labelled **provisional**.

## 4. Weaknesses, strengths and recommendations (`server/src/lib/profile.js`)

Each phishing template has weakness **tags**: `links`, `sender`, `urgency`, `authority`, `attachments`, `credentials`. For each tag, over the employee's resolved simulations:

- *n* = simulations that tested the tag
- *f* = simulations with a click
- credentials use submissions instead of clicks

| Rule | Result |
|---|---|
| f ≥ 1 **and** (f / n ≥ 0.5 **or** one of the 2 most recent resolved simulations failed on this tag) | **Weakness** |
| n ≥ 2 **and** f = 0 | **Strength** |
| Phishing not clicked ≥ 2 and reported < 34 % of them | **Weakness: reporting** |
| Phishing not clicked ≥ 2 and reported ≥ 50 % of them | **Strength: reporting** |

Each weakness maps to one module:

| Weakness | Module |
|---|---|
| links | Suspicious Links and Fake Websites |
| sender | Identifying Suspicious Emails |
| urgency | Social Engineering Awareness |
| authority | Business Email Compromise |
| attachments | Dangerous Attachments |
| credentials | Password Security and MFA |
| reporting | Safe Browsing and Reporting Practices |

- **Addressed:** a weakness is addressed when its module was completed after the latest failure. Addressed weaknesses stop producing recommendations.
- **Recommendation priority:** 2 × failures, + 2 if the failure rate is ≥ 50 %, + 3 if a recent simulation failed.
- Employees with no history are recommended Introduction to Phishing. So is anyone with 2 or more total clicks who has not completed it.

**Automatic assignment after a mistake** (`server/src/lib/sim.js → recordAction`):

- A click assigns the module for the scenario's main tag; a submission assigns Password Security and MFA.
- Two or more failures also assign Introduction to Phishing.

## 5. Quizzes

- Grading happens on the server. The correct answers never reach the browser.
- score = round(100 × correct ÷ questions). **Pass mark: 70 %.**
- A module becomes *completed* only after a passing attempt. The best score and the number of attempts are kept.

## 6. Adaptive simulation level (`server/src/lib/adaptive.js`)

Based on the last 4 resolved simulations:

| Level | Condition |
|---|---|
| Beginner | no history yet; or half or more were clicked; or the most recent one was clicked and data was submitted in the window |
| Advanced | at least 2 simulations, no clicks, and a report rate of at least 50 % |
| Intermediate | everyone else |

## 7. Campaign effectiveness (`server/src/routes/analytics.js → comparison`)

- **Matched cohort:** only employees who received **both** the baseline and the follow-up campaign are compared, so changes in who took part do not distort the result.
- **Metrics compared:** click, report and submission rate, training completion and average risk.
- Average risk on each side uses the point-in-time score at that campaign.

## 8. Risk model back-test (`backtest()`)

1. Score every employee as of 1 ms before the second-to-last completed campaign was sent.
2. Label: did they click in either of the last two completed campaigns?
3. Report accuracy, precision and recall at score ≥ 50, ROC-AUC (Mann–Whitney), and observed vs predicted rate per risk level.

The back-test is hidden unless there are at least 10 labelled employees and both outcomes occur.
