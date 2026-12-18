# Rakushoku v3.9.4 — Japanese-language recipes

- AI recipe prompt now requires all user-facing recipe fields to be written in natural Japanese.
- Dish name, description, recommendation reason, difficulty, ingredient names/amounts, and cooking steps are Japanese.
- Ingredient quantities use familiar Japanese units (g, ml, 大さじ, 小さじ, 個, 枚).
- Gemini and Groq prompt instructions both enforce Japanese output.

Update:
1. Stop the server with Control+C.
2. Extract this ZIP to a new folder.
3. Copy your `.env` file into the project root.
4. Copy `data/rakushoku-users.sqlite` into the new `data/` folder to preserve accounts.
5. Run `npm install` and `npm start`.

Note: Previously cached daily recommendations may remain in the daily cache. If you want to regenerate them in Japanese, back up and remove `data/daily-recommendation-cache.json`, then restart the app.
