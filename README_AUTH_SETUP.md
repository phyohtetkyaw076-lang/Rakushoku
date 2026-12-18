# Rakushoku v3.9.0 — Real Login & My Account

## What's new
- SQLite database at `data/rakushoku-users.sqlite`
- User registration and login using email + password
- Passwords stored as salted scrypt hashes (never plain text)
- HttpOnly, SameSite=Lax session cookie; server-side session records expire after 7 days
- My Account profile name update, password change, and logout
- Basic per-IP login attempt throttling
- Existing food guide, recipe, image and restaurant features retained

## Requirements
- Node.js 24 recommended (the app uses the built-in `node:sqlite` module)
- npm

## Run
```bash
npm install
npm start
```
Open http://localhost:3000 and click **My Account** to register.

## Important when replacing your old project
1. Keep a backup of your current project.
2. Extract this ZIP to a new folder.
3. Copy your existing `.env` file into the new project root. Do not put API keys in `public/.env`.
4. Run `npm install`, then `npm start`.
5. Your account database is created automatically at `data/rakushoku-users.sqlite` after the server starts.

## Database backup
Stop the server, then copy `data/rakushoku-users.sqlite` to a safe location. The database contains user emails and password hashes, so keep it private. Do not commit it to GitHub.

## Security notes
- Passwords are hashed with Node.js scrypt and a random per-user salt.
- Session tokens are random and only their SHA-256 hashes are stored in SQLite.
- Cookies are HttpOnly and SameSite=Lax. In production (`NODE_ENV=production`), the cookie also uses Secure; deploy behind HTTPS.
- This is a starter authentication implementation. For public production deployment, add HTTPS, CSRF protection for state-changing endpoints, account recovery/email verification, and stronger distributed rate limiting.
