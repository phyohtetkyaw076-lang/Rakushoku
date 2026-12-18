# Rakushoku v3.9.2 — Recommendation and Food Image Fix

## Fixes
- Added a single-flight guard to the daily recommendation loader. If weather initialization and a user click trigger the same load at once, only one render sequence runs.
- Prevented identical dish IDs/names from appearing in multiple meal slots in the same render.
- Improved Pixabay image matching: searches with the dish name and ingredients, ranks candidate tags, and rejects unrelated generic stock photos instead of selecting the first popular image.
- Recommendation cache now accepts external Pixabay image URLs, so a successfully selected dish/photo stays stable and does not trigger another image search on every refresh.
- Changed the recommendation cache namespace to `image-match-v2` so old cached mismatched photos are not reused.
- Varied local fallback selection by meal slot to reduce repeated dishes across breakfast/lunch/dinner.

## Update
1. Stop the current server with Control+C.
2. Extract this ZIP into a new folder.
3. Copy your `.env` from the current project into the new project root.
4. Copy `data/rakushoku-users.sqlite` from the current project into the new `data/` folder to preserve registered accounts.
5. Run `npm install`, then `npm start`.

The first recommendation refresh after updating may take longer because the app creates fresh daily recommendations and verifies image relevance.
