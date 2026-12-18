# Rakushoku Pixabay Food Images

This project now checks Pixabay first for food photos when `PIXABAY_API_KEY` is configured.
If Pixabay has no matching result or its API is temporarily unavailable, the existing image providers remain as fallbacks.

## Configuration

Your `.env` should contain:

```env
PIXABAY_API_KEY=your_pixabay_api_key
```

Keep `.env` private. Do not commit it to GitHub or share it publicly.

## Start

```bash
npm install
npm start
```

Then open the app and refresh the daily recommendations. The API key is used only on the server; it is not sent to browser JavaScript.

## Image provider status

Open `/api/ai/status` on your local app. It reports `pixabayConfigured` and `imageProvider`.
