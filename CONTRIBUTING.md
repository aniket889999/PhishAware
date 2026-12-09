# Contributing

## Workflow for the team
1. Run `npm run doctor` to confirm your setup, then `npm run dev`.
2. Create a branch per change: `git switch -c feature/short-name`.
3. Keep commits small, with messages that say what changed and why.
4. Before pushing, run `npm test` (API + ML) and `npm run build`.
5. Open a pull request. CI runs the same checks on Ubuntu and Windows, and another member reviews.

## Conventions
- **Backend:**
  - Validate every request body with `validate()` from `server/src/lib/validate.js`.
  - Use parameterised SQL only.
  - Add new columns through additive migrations in `server/src/db.js`, never by dropping data.
- **Content:**
  - Templates and modules live in `server/src/lib/content.js` and sync automatically on start.
  - Give every phishing template weakness `tags` and use fictional brands only.
- **Scores:** if you change a formula, update `docs/SCORING.md` in the same commit.
- **ML:**
  - After changing `ml/train.py`, run `npm run train` and `npm run test:ml`.
  - Never edit `metrics.json` by hand.
- **Frontend:** every data view needs loading, error and empty states. Show only numbers that come from the API.

## Scope
PhishAware is a training platform. Please do not add real email delivery, URL scanning, mailbox scanning or social-media monitoring.
