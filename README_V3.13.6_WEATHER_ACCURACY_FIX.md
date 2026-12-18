# 楽食 v3.13.6 — Weather Accuracy Fix

## What changed
- Weather cache is now independent of the general 24-hour application cache.
- Live weather cache is limited to 5 minutes.
- The `refresh=1` query parameter bypasses weather cache.
- The browser's weather refresh button requests a fresh GPS fix (`maximumAge: 0`, high accuracy).
- Weather requests disable browser HTTP caching.
- Stale weather is no longer returned as if it were current. If Open-Meteo cannot be reached after retries, `/api/weather` returns HTTP 503 and the UI shows that weather is unavailable.
- Weather responses include fetch time, timezone, and coordinates for diagnosis.
- App version is now 3.13.6.

## Install
1. Back up your existing project.
2. Extract this ZIP over the project, preserving your existing `.env` and `data/rakushoku-users.sqlite`.
3. Do not delete your `.env`, database, or other user data.
4. Run `node server.js`.

## Notes
- Browser location permission must be allowed.
- A fresh weather result still depends on GPS availability and Open-Meteo connectivity.
- If live weather cannot be fetched, the app intentionally shows an unavailable message rather than displaying old temperature data.
