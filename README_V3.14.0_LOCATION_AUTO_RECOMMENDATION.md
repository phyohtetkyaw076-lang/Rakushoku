# 楽食 v3.14.0 — First-login location & automatic food recommendation

## Changes
- Login and registration now return to the home page.
- On home page load, the browser geolocation permission request is triggered automatically.
- When the user allows location, the app fetches current weather and automatically loads today's recommendation and hero recommendations.
- If weather lookup fails, the app still attempts food recommendations using the location and local/default weather state.
- Bundled food photos are used when recommendation image URLs are missing or fail:
  - ramen, curry, sushi, takoyaki local photos
  - generic Japanese food feast photo for other dishes
- Location denial shows clear guidance and the user can retry with the "現在地を更新" button.

## Run
Keep your existing `.env` and SQLite database. Then run:

```bash
npm install
npm start
```

Open `http://localhost:3000`.

## Notes
- Browser location permission is controlled by Safari/Chrome. It can only be granted by the user.
- Geolocation generally requires `localhost` or HTTPS.
- If permission was previously denied, change the site's Location permission in browser settings, reload, and click "現在地を更新".
