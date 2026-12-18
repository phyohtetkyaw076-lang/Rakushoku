# 楽食 – Daily Food Recommendation & Recipe Features (v3.6.0)

## Features
- Daily recommendation for breakfast, lunch, and dinner.
- Recommendation considers Japan-local date, meal period, weather, temperature, budget, and optional food preference.
- Free-tier-friendly AI discovery using Gemini, with optional Groq provider fallback.
- Public recipe/image lookup using TheMealDB and Wikimedia Commons.
- Food cards show an image when a matching source image is available, Japanese/English name, cooking time, calories, and budget when supplied.
- Food detail modal includes description, ingredients, quantities, step-by-step cooking instructions, and source links.
- Food catalogue is stored in `data/foods.json`; discovered items are saved in `data/discovered-foods.json`.
- `/api/foods`, `/api/foods/:id`, `/api/recommendation`, `/api/ai/status`, and `/api/health` endpoints.
- Daily recommendation cache separates meal, weather, temperature, budget, preference, and approximate location.

## Setup
1. Extract the ZIP.
2. Keep your own `.env` file if one already exists. The ZIP intentionally does not include secrets.
3. If you do not have `.env`, copy `.env.example` to `.env`.
4. Add a Gemini API key from https://aistudio.google.com/apikey:

   ```env
   GEMINI_API_KEY=your_gemini_api_key
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```

5. Optional: configure Groq as a fallback if your account has quota/access:

   ```env
   GROQ_API_KEY=your_groq_api_key
   GROQ_MODEL=openai/gpt-oss-20b
   ```

6. Install and run:

   ```bash
   npm install
   npm start
   ```

7. Open `http://localhost:3000`.

## Free-tier and source limitations
- Gemini free-tier access, model availability, and rate limits depend on Google's current account and region rules.
- Google Search grounding is not enabled in this free-tier build. The app uses AI to suggest a dish, then checks TheMealDB and Wikimedia Commons for matching public recipe/image data. It is not a full general-purpose live web search engine.
- Groq is optional; availability, model access, and quota depend on the Groq account and may not be free for every model or usage tier.
- TheMealDB's public key `1` is intended for development/testing. Spoonacular is optional and may incur charges; leave its key blank for the free setup.
- If no matching public recipe/image is found, the app can still show an AI-suggested dish, but generated ingredients/steps are not independently verified. Nutrition and price estimates should not be treated as verified facts.
- Keep API keys in `.env` only. Never expose them in frontend code, screenshots, or GitHub.

## Test endpoints

```bash
curl http://localhost:3000/api/health
curl http://localhost:3000/api/ai/status
curl "http://localhost:3000/api/recommendation?meal=lunch&weather=rainy&temperature=12&budget=1000&preference=Japanese%20food"
```

A successful AI suggestion returns `source: "internet-ai"`, plus `aiProvider`, `aiModel`, and `discoveryMode`. If all configured AI providers fail or no key is configured, the local catalogue fallback remains available.

## Existing features preserved
- Existing restaurant search and Overpass provider failover.
- Existing geocoding and Open-Meteo weather endpoint.
- Existing location selection and restaurant cards.
- Existing MCP server and project package dependencies.

## Current food recommendation architecture
See `README_GEMINI_WIKIMEDIA_ARCHITECTURE.md` for the current Gemini recipe + Gemini image generation setup.


## v3.8.0 image provider
Food images now use BytePlus ModelArk Seedream when `ARK_API_KEY` is configured. See `README_SEEDREAM_SETUP.md`.


## v4.3.0 Home screen artwork
The Home page now uses the supplied Rakushoku Ramen Food Guide artwork as a full-width responsive hero. Existing daily recommendations, recipes, weather, and restaurant search sections remain below it.
\n\n## v4.4.0 Functional homepage redesign\nRebuilt the header and hero using semantic HTML/CSS components rather than using a flattened screenshot. Navigation links scroll to live app sections; search button focuses the existing place search; hero CTA scrolls to the daily recommendation; mobile navigation has a working toggle. Existing app.js and API routes are retained.\n
## v5.0.0 — Japanese Red & White redesign
Complete visual redesign across the homepage, navigation, weather panel, AI daily meals, food cards, restaurant search, filters, restaurant results, and recipe modal. Uses a Japanese vermilion red, warm white, subtle washi-inspired texture, and editorial Japanese typography. The reference screenshot is not embedded as a page background; the hero uses a separate ramen bowl asset with CSS composition. Existing app.js, API endpoints, Gemini/Seedream integration, search IDs, recommendation IDs, and recipe modal hooks are retained.

## v5.1.0 — Unified Japanese Red & White redesign
Rebuilt the complete Home experience and page layout with a consistent vermilion, ivory, and charcoal Japanese editorial design. Includes a newly generated ramen hero visual (cropped from the new concept artwork, not a flattened screenshot), rebuilt navigation, weather overview, three-meal AI recommendation cards, restaurant search panel, category/radius filters, restaurant result cards, recipe modal, and responsive mobile layouts. Existing backend/API routes and feature logic are retained; the recommendation renderer now groups each meal heading and card into a responsive meal panel.
