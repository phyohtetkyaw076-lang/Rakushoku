# Rakushoku v3.11.4 – Gemini JSON response fix

## Changes
- Gemini food generation now requests JSON with a lower temperature.
- The response parser handles Markdown fences and extracts a balanced JSON object safely.
- Common trailing-comma JSON errors are repaired before parsing.
- The generated food object is validated (dish name, ingredients array, steps array).
- If the first response is malformed, the server retries once with an explicit JSON-only correction instruction.
- If the retry still fails, the existing recommendation flow falls back to the local food catalogue.
- Server logs show which attempt failed and a short response preview; API keys are not logged.

## Setup
1. Extract this ZIP into a new folder.
2. Copy your own `.env` into the project root. Keep API keys private.
3. Copy your existing `data/rakushoku-users.sqlite` if you want to preserve accounts.
4. Run `npm install` then `npm start`.

## API key note
`GEMINI_API_KEY` is used to generate dish names and recipes. `PIXABAY_API_KEY` is used to search for food photos; Pixabay does not generate recipe text. If Gemini fails twice, the app uses the local food catalogue.
