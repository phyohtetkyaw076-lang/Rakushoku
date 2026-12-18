# Rakushoku v3.9.5 — Daily meal and image fallback fix

## Fixes
- Daily recommendation loader now retries a duplicate meal using a local catalogue selection that excludes already selected dish IDs.
- Recommendation cache namespace changed to v3 so previous cached duplicate responses are not reused.
- Local fallback selector supports exclusions and selects from the meal-specific catalogue.
- Added a visible emoji/gradient image fallback when Pixabay has no sufficiently relevant photograph; it no longer leaves an empty purple image area.
- Recipe detail section headings are Japanese: 材料 / 作り方 / 参考リンク.
- Existing login, SQLite accounts, Japanese recipe generation, and app design are retained.

## Update
1. Stop server with Control+C.
2. Extract this ZIP into a new folder.
3. Copy your `.env` from the old project.
4. Copy `data/rakushoku-users.sqlite` if you have already registered accounts.
5. Run `npm install` and `npm start`.
