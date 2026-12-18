# Rakushoku v3.11.9 – Daily Food Rotation Fix

- Keeps the existing UI and running-character search animation.
- Fixes local fallback selection so it rotates by Japan-local calendar day.
- Uses the available meal/weather/budget-compatible pool.
- Consecutive Japan-local days advance to a different catalogue entry when at least two eligible foods exist.
- Gemini discovery remains the primary online discovery path; local catalogue remains the fallback.
- No API keys or `.env` are included in this archive.

Update:
1. Extract this ZIP into a new folder.
2. Copy your own `.env` and `data/rakushoku-users.sqlite` from your existing project.
3. Run `npm install` then `npm start`.
