# Rakushoku v3.11.0 — Search Animation & Restaurant Photos

## Changes
- Added a moving magnifying-glass search animation while searching for areas and restaurants.
- Added restaurant exterior photo slots to restaurant result cards.
- Restaurant photos are requested lazily as cards approach the screen, rather than requesting every photo immediately.
- Uses Google Places API (New) and shows photo author attribution when supplied.
- If no Google photo is available or the API key is not configured, the card keeps a decorative shop placeholder.
- Google Place IDs are cached in memory to reduce repeat text-search requests; photo media URLs are requested fresh.

## Setup
Add `GOOGLE_MAPS_API_KEY=your_key` to `.env`. Enable Places API (New), configure billing, and restrict the key.

## Run
```bash
npm install
npm start
```

Note: This code has syntax-checked locally. Live Google Places photo retrieval requires your own API key and has not been tested against your Google Cloud project. Photo selection is the first photo Google returns; it is not guaranteed to be an exterior view.
