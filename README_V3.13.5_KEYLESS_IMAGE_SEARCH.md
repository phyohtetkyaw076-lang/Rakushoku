# 楽食 v3.13.5 — Keyless Food Image Search

- Food photos are searched without adding API keys using Wikimedia Commons and Openverse.
- TheMealDB is a further fallback using its public test key.
- Pixabay is used only if PIXABAY_API_KEY is already configured.
- Gemini image generation is no longer called, avoiding image quota 429 errors.
- Successful matches are stored in `data/food-image-cache.json` and reused.
- If all providers fail or no relevant image is available, the existing local placeholder remains in use.

Image availability depends on internet connectivity, source coverage, licensing and rate limits; no external image service can guarantee a result for every dish.
