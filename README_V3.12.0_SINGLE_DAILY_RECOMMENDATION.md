# Rakushoku v3.12.0

- Shows exactly one recommendation for the current Japan-local time period.
- 05:00–09:59: breakfast; 10:00–15:59: lunch; otherwise dinner.
- Uses current weather and temperature inputs for the recommendation request.
- No longer renders three meal cards or rotates through three hero recommendations.
- Replaces the running/crashing search character with a subtle gently swaying sign indicator.
- Keeps existing app layout, theme, food cards, and API configuration.
- No `.env` or private database is included.

Update:
1. Extract into a new folder.
2. Copy your own `.env` and `data/rakushoku-users.sqlite` from your existing project.
3. Run `npm install` and `npm start`.
