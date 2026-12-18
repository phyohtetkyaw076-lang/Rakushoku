# 楽食 — Free-tier AI Food Discovery (v3.6.0)

This build removes the required OpenAI API dependency and adds a free-tier-friendly AI provider setup for a school project.

## AI provider setup

### Recommended: Gemini API

1. Open https://aistudio.google.com/apikey and create an API key.
2. Copy `.env.example` to `.env` only if you do not already have a `.env` file.
3. Add your key:

   ```env
   GEMINI_API_KEY=your_real_gemini_api_key
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```

4. Keep the key on the server in `.env`. Never put it in `public/app.js`, HTML, GitHub, or screenshots.

Google's free tier is subject to model availability, rate limits, and usage terms. Google Search grounding is not included in the free tier for newer Gemini 3.x models, so this project does not claim to perform Google Search grounding.

### Optional: Groq fallback

You can also configure Groq if your account has access to an appropriate free/developer quota:

```env
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=openai/gpt-oss-20b
```

Gemini is tried first. If Gemini is unavailable and a Groq key is configured, the app tries Groq. Groq quotas and model availability depend on your account and may not be free in every situation.

## Free/public data sources

- TheMealDB — recipe search and structured ingredients/steps (public test key `1` for development).
- Wikimedia Commons — food images with available attribution/license metadata.
- Open-Meteo — weather (existing endpoint preserved).
- OpenStreetMap / Overpass — nearby restaurants (existing endpoint and provider failover preserved).

The AI suggests a dish; TheMealDB and Wikimedia are queried for matching recipe/image data. This is not the same as a full general-purpose live web search. If no matching recipe or image is found, AI-provided cooking details are marked unverified and the image may be empty. Do not treat AI-generated calories or budgets as verified nutrition/pricing facts.

Spoonacular remains optional and may incur charges; leave `SPOONACULAR_API_KEY` blank for the free setup.

## Install and run

```bash
npm install
npm start
```

Open `http://localhost:3000`.

## Test endpoints

```bash
curl http://localhost:3000/api/health
curl http://localhost:3000/api/ai/status
curl "http://localhost:3000/api/recommendation?meal=lunch&weather=rainy&temperature=12&budget=1000&preference=Japanese%20food"
```

The recommendation response includes `source`, `aiProvider`, `aiModel`, `discoveryMode`, `image`, and `recipeSources`. A successful AI recommendation uses `source: "internet-ai"`. If no provider succeeds, the app returns a local catalogue fallback and logs the provider error in the server terminal.

## Other changes

- Fixed daily cache key collisions by including meal, weather, temperature, budget, preference, and approximate location.
- Added `/api/ai/status` to show configured provider status without exposing API keys.
- Kept the existing local catalogue fallback, discovered-food storage, recipe detail API, daily Japan-local cache, weather, geocoding, and restaurant search.
