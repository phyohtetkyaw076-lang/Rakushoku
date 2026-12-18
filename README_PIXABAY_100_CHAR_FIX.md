# Rakushoku v3.9.3 — Pixabay query and Gemini image quota fix

- Pixabay search query is limited to 100 characters, prioritizing the dish name and adding ingredients only when they fit.
- When Pixabay is configured but returns an error or no sufficiently relevant image, the app no longer calls Gemini image generation as a fallback. This prevents repeated Gemini image quota 429 errors; the UI uses its built-in food-image fallback instead.
- Gemini remains available for the text-based food recommendation/recipe generation.

Update:
1. Stop the server with Control+C.
2. Extract this ZIP into a new folder.
3. Copy the existing `.env` into the new project root.
4. Copy `data/rakushoku-users.sqlite` from the old project into the new `data/` folder to preserve accounts.
5. Run `npm install` and `npm start`.
