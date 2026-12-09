# Changelog

## 2026-12-09: Adaptive training release
- **Adaptive training engine:**
  - weakness tags on every scenario, and per-employee strengths and weaknesses
  - recommendations with reasons, a training-needs view and one-click assignment
  - passing the module closes the weakness
- **Modules and scenarios:**
  - eight modules, with objectives, examples and warning signs; quizzes graded on the server
  - five new scenarios and two new legitimate decoys
- **Campaigns:** individual employee targeting and a difficulty filter.
- **Dashboards:**
  - live admin KPIs, awareness over time and department risk distribution
  - employee recommendations and mistake explanations
- **ML:**
  - a consistent risk target and a recent-click feature
  - a comparison with Naive Bayes and Random Forest
  - provisional scores and a predicted-vs-observed back-test
- **Reports and audit:**
  - department, training and before/after CSV reports
  - employee editing
  - wider audit coverage, including denied access
- **Practice Lab:** the Email Analyzer is reframed as a learning aid.
- **Windows 11:**
  - a cross-platform Python launcher and Node version check
  - PowerShell guide and `npm run doctor`
- **Tooling and docs:**
  - CI on Ubuntu and Windows
  - `.gitattributes`, `.editorconfig`, `.nvmrc`
  - dataset documentation, SECURITY.md, CONTRIBUTING.md, docs/SCORING.md, docs/DEMO_GUIDE.md
- **Tests:** 24 API integration tests and 8 ML unit tests.

## 2026-12-06: Analytics release
- **New features:** adaptive simulation levels, the pre/post comparison on a matched cohort, department analytics with a heatmap, and the project evaluation dashboard.
- **Security:** hardening, covering the secret handling, validation, CORS, CSP and audit log.
- **Docs and design:**
  - workflow demo recordings
  - README rewrite
  - Untitled UI restyle

## 2026-12-06: Initial release
- Phishing simulation, the employee inbox and teachable moments.
- Training modules, the ML risk score and the email classifier.
- Reports.
