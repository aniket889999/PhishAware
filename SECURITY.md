# Security and responsible use

## Intended use
PhishAware is for **authorised, internal security-awareness training only**.

- Simulations are delivered to the platform's own inbox. The project contains **no code for sending real email**, and none should be added.
- All brands and domains in the scenarios are fictional. Do not adapt the templates to impersonate real organisations or people.
- Simulated sign-in pages record only that a form was submitted. **Typed input is never read, sent or stored**, and `npm test` checks this.
- Tell employees that the organisation runs awareness simulations. Use risk scores to target training, never to discipline staff.

## Deployment checklist
- Set a strong `JWT_SECRET` (32+ random characters) in `.env`, and never commit `.env`.
- Set `NODE_ENV=production`, so the server refuses to start without a secret.
- Change or remove the demo accounts (`npm run seed` creates them with known passwords).
- Restrict `CORS_ORIGIN` to your own front-end address.
- Serve the app over HTTPS behind a reverse proxy.
- Review the audit log regularly (Admin → Reports).

## Reporting a vulnerability
Please do not open a public issue. Contact the maintainers privately through the repository owner's GitHub profile, and include steps to reproduce. We aim to reply within 7 days.
