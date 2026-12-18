# Rakushoku v3.11.5

## Changes
- Replaced the magnifying-glass search animation with a running character.
- When no restaurants are found, the character bumps into a sign and falls.
- Removed the permanently displayed photo-loading text; a small spinner is shown while loading.
- Fixed restaurant photo lazy loading: IntersectionObserver now observes the visible photo wrapper instead of the hidden image element. The previous hidden-image observer could prevent photo requests from starting.
- Kept the existing Google Places photo endpoint and Pixabay/Gemini/local food recommendation logic.

## Setup
1. Extract this ZIP into a new folder.
2. Copy your own `.env` into the project root (do not share it).
3. Copy your existing SQLite database into `data/` if you need to keep accounts and favorites.
4. Run `npm install`, then `npm start`.

Google Places photos still require a valid `GOOGLE_MAPS_API_KEY`, Places API (New) enabled, and billing configured. The first Google photo is not guaranteed to be an exterior photo. If Google has no photo, the UI shows a fallback instead of an endless loading state.
