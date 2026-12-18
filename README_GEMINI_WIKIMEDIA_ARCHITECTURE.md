# Rakushoku – Gemini recipes + Gemini-generated food images

## Daily recommendation flow
1. Open-Meteo provides current weather.
2. Gemini text model selects the dish and generates its description, ingredients, quantities, cooking steps, and estimated cooking time / calories / budget.
3. Gemini image model (`GEMINI_IMAGE_MODEL`, default `gemini-3.1-flash-image`) creates a photorealistic image of that exact recommended dish.
4. Generated images are saved locally under `public/generated-food-images/` and served by the Express static server.
5. OpenStreetMap remains responsible for nearby real-world places and restaurants.

Wikimedia Commons is no longer used for recommendation food photos. Spoonacular and TheMealDB are not used by the daily recommendation flow. Groq is not used as an AI fallback.

## Configuration
Keep your existing `GEMINI_API_KEY` in `.env`. Optionally set:
`GEMINI_IMAGE_MODEL=gemini-3.1-flash-image`

The text-generation model remains controlled separately by `GEMINI_MODEL`.

## Important notes
- Image generation is a separate Gemini API request and may have separate model availability, quota, and billing from text generation. Confirm that your Google AI Studio API key/account can access the selected image model.
- Gemini may fail to return an image because of quota, model access, safety filtering, or temporary service errors. In that case, the recipe is still returned and the UI uses its fallback food icon.
- Gemini-generated recipes and nutrition values are AI-generated, not externally verified. Calories, budget, and nutrition are estimates.
- Generated images are stored locally. If deploying to a platform with ephemeral storage, use persistent storage or object storage so images survive restarts/redeployments.

## Run
1. Copy your own `.env` into this project folder. The ZIP intentionally excludes `.env` and `node_modules`.
2. Ensure `GEMINI_API_KEY` is set.
3. Run `npm install`, then `npm start`.
4. Open `http://localhost:3000`.
