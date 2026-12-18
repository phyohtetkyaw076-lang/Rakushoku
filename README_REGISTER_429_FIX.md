# Rakushoku v3.9.1 — Registration / API 429 Fix

## Fixes
- Corrected the email validation regular expression in `/api/auth/register`. The previous expression incorrectly treated the whitespace escape as a literal backslash/s character, rejecting valid email addresses with HTTP 400.
- Increased the global API request threshold from 60 to 180 requests per minute to reduce false 429 errors when the app loads several API-backed sections or the user refreshes/retries.

## Update
1. Stop the old server with `Control + C`.
2. Extract this project into a new folder.
3. Copy your existing root `.env` into the new project root.
4. If you already registered users in the previous v3.9.0 folder, copy `data/rakushoku-users.sqlite` into this version's `data/` folder so those accounts remain available.
5. Run `npm install` and `npm start`.

The 429 limit still exists as basic protection; it is not disabled.
