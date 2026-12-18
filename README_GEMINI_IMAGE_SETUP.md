# Rakushoku – Gemini AI food discovery

## What Gemini handles
1. Gemini text model selects one dish based on meal time, weather, temperature, budget, and preference.
2. The same Gemini text model generates the food description, ingredients, quantities, cooking steps, and estimated facts.
3. A Gemini image-generation model creates a photo of that exact dish.
4. The server saves the generated image in `public/generated-food-images/` and serves it through Express.
5. Open-Meteo still provides weather. OpenStreetMap still provides nearby real-world restaurants.

Wikimedia, Spoonacular, and TheMealDB are not used in the daily recommendation flow. If Gemini image generation fails because of model access, quota, safety filtering, or network errors, the recipe is still returned with a placeholder image and the server logs the reason.

## Configuration
Keep your own `GEMINI_API_KEY` in `.env`.
- `GEMINI_MODEL` controls text/recipe generation.
- `GEMINI_IMAGE_MODEL` controls image generation; default: `gemini-2.5-flash-image`.

Example `.env` entries:
```env
GEMINI_API_KEY=your_google_ai_studio_key
GEMINI_MODEL=gemini-2.5-flash-lite
GEMINI_IMAGE_MODEL=gemini-2.5-flash-image
PORT=3000
```
Use model IDs enabled for your Google AI Studio API key. Image generation can have separate model availability, quota, and billing from text generation.

## Run
1. Copy your existing `.env` into this project folder. The ZIP intentionally excludes `.env` and `node_modules`.
2. Ensure `GEMINI_API_KEY` is set.
3. Run `npm install`.
4. Run `npm start`.
5. Open `http://localhost:3000`.

Generated images are stored locally. If you deploy to a host with ephemeral storage, configure persistent storage or object storage to retain them across restarts/redeployments.

Recipes and nutrition values are AI-generated estimates, not externally verified. Check ingredient quantities and cook food safely.
