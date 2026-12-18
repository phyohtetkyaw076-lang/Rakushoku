# Rakushoku v3.13.1 — Pixabay Dish Keyword Mapping

- Added trusted dish-specific Pixabay search keywords for 牛丼 (gyudon), カツ丼, 天丼, 海鮮丼, 中華丼, and 麻婆豆腐.
- Kept strict image tag matching and rejection of people/chef/restaurant images. If Pixabay cannot verify a dish-related photo, the app still uses its bundled fallback rather than an unrelated image.
- No new API key is required. The existing PIXABAY_API_KEY is used.

Upgrade: replace the old project with this complete ZIP, copy your own `.env` into the project root, then run `npm install` and `npm start`.
