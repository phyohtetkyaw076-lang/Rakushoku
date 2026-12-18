# Rakushoku v3.13.3 — Dish Photo Fallback

- Pixabay remains the first choice for verified dish-specific photos.
- When Pixabay has no trusted matching photo, the server can generate a dish-specific image with Gemini if `GEMINI_API_KEY` is configured.
- Gemini image generation is optional and may consume quota/paid usage.
- If neither source can provide a photo, the UI uses its neutral placeholder; it will not substitute an unrelated ramen/sushi photo.
- Added `GEMINI_IMAGE_MODEL` to `.env.example` (default: `gemini-2.5-flash-image`).

Required for AI-generated fallback: `GEMINI_API_KEY`.
Pixabay search continues to use `PIXABAY_API_KEY`.
