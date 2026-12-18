# Rakushoku v3.8.0 — Gemini + Seedream

## AI responsibilities
- Gemini text model: daily dish recommendations, descriptions, ingredients, and recipes.
- BytePlus ModelArk Seedream 5.5: automatic food-image generation when `ARK_API_KEY` is configured.
- If no BytePlus key is configured, the existing Gemini image-generation path remains as a fallback.
- Generated images are downloaded immediately and saved locally under `public/generated-food-images/`; this avoids relying on BytePlus temporary image URLs (which expire after 24 hours).

## Configure API keys
Keep keys in `.env` in the project root. Never put them in frontend JavaScript or commit `.env` to GitHub.

```env
GEMINI_API_KEY=your_google_ai_studio_key
GEMINI_MODEL=gemini-2.5-flash-lite
ARK_API_KEY=your_byteplus_modelark_key
ARK_BASE_URL=https://ark.ap-southeast.bytepluses.com/api/v3
ARK_MODEL_ID=dola-seedream-5-5-261028
PORT=3000
```

### Obtain the Seedream key
1. Sign in to the BytePlus ModelArk console.
2. Select the Singapore / `ap-southeast-1` region (matching the Base URL above).
3. Activate the Dola Seedream 5.5 image model and create an API key.
4. Copy the key into `ARK_API_KEY`. Use the model ID shown in your ModelArk console if it differs from the example.
5. Check ModelArk pricing and usage limits before generating images. Image generation is a paid API service; costs depend on model and output resolution.

Official docs:
- Image generation API: https://docs.byteplus.com/en/docs/modelark/image-generation-api
- Seedream 5.5 tutorial: https://docs.byteplus.com/en/docs/modelark/seedream-5-5
- Model pricing: https://docs.byteplus.com/en/docs/modelark/model-pricing

## Run
1. Copy `.env.example` to `.env` and add both API keys.
2. Run `npm install`.
3. Run `npm start`.
4. Open `http://localhost:3000`.
5. Check `http://localhost:3000/api/ai/status`; `seedreamConfigured` should be `true` and `imageProvider` should be `byteplus-seedream`.

## Notes
- The server uses Seedream first whenever `ARK_API_KEY` exists. If a Seedream request fails, the recipe remains available and the error is logged; it does not silently spend Gemini image quota as a second attempt.
- The server downloads the returned image URL immediately because BytePlus documents that generated image URLs expire after 24 hours.
- API calls may incur charges. Do not expose API keys in screenshots or share them in chat.
