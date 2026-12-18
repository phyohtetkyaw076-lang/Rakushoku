# Rakushoku v3.13.2 — Custom Restaurant Search Relevance Fix

## Fix
- Custom restaurant search now searches OSM `cuisine`, `cuisine:ja`, `name`, `name:ja`, `name:en`, `shop`, and `amenity` tags.
- Added aliases for English/Japanese ice cream searches: `ice`, `ice cream`, `アイス`, `アイスクリーム`, `ジェラート`, and `ソフトクリーム`.
- Results are filtered again on the server against the requested keyword/aliases, so unrelated restaurants (for example ramen shops when searching for ice cream) are not shown as matches.
- Existing category chips and the custom search input remain available.

## Notes
- Search coverage depends on OpenStreetMap data and tagging. If a nearby ice cream shop is not mapped/tagged, the result can be empty rather than showing an unrelated ramen shop.
- No new API key is required. Overpass/OpenStreetMap remains the provider for nearby custom-category search.
- Keep your own `.env` file outside the ZIP and copy it into the extracted project folder.
