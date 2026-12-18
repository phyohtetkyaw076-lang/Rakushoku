# Rakushoku v3.13.0 — Custom Restaurant Search + AI Food Assistant

## What's new

1. **Custom restaurant keyword search**
   - Existing cuisine chips remain available.
   - Users can type a dish or cuisine such as `たこ焼き`, `韓国料理`, `うどん`, or `ベトナム料理`.
   - The server searches OpenStreetMap food venues using the custom keyword and selected radius.
   - A small alias map supports common Japanese cuisine terms where OSM uses English cuisine tags.

2. **Dedicated conversational AI Food Assistant**
   - Separate from the automatic daily recommendation and hero carousel.
   - Users can describe their mood, cravings, budget, or preferences in Japanese or Burmese.
   - Groq answers conversationally in the same language and may use the current weather context.
   - Requires `GROQ_API_KEY` in the user's own `.env` file.

## Setup

Keep your existing `.env` file private and copy it into the extracted project folder. Do not share API keys. Then run:

```bash
npm install
npm start
```

## Notes

- Restaurant search results depend on OpenStreetMap coverage and may not find every venue or every free-text phrase.
- The AI assistant requires a working Groq API key, network access, and available Groq quota.
- No `.env`, API key, `node_modules`, or personal SQLite database is included in this ZIP.
