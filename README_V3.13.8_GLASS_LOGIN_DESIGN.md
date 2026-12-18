# Rakushoku v3.13.8 – Food Background Login Design

- Rebuilt `public/login.html` to match the supplied food-photography glassmorphism reference.
- Added a bundled Japanese-food background at `public/images/login-beach.png (now contains the bundled food photograph)`; no external image API or key is needed.
- Preserved the existing `/api/auth/login` and `/api/auth/register` form contracts and `account-pages.js` integration.
- Added responsive layout, password visibility toggles, accessible tab states, and a clear message for the not-yet-implemented password reset flow.
- Updated app/package version to 3.13.8.

Run with `node server.js`. Keep your existing `.env` and SQLite database when replacing project files.
