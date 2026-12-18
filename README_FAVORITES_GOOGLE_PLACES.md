# Rakushoku v3.10.0 — My Account Favorites + Google Places Photos

## Added
- Signed-in users can save/remove favorite foods.
- Signed-in users can search real businesses with Google Places API (New), view photos, and save/remove favorite places.
- Saved places can show fresh Google Place Photos; image author attributions are displayed when Google supplies them.
- Google Maps link is shown for each saved place.
- Favorites are stored per user in the existing SQLite database.

## Google API setup
1. In Google Cloud Console, create/select a project and enable **Places API (New)**.
2. Enable billing for the Google Cloud project and create an API key.
3. Restrict the key to Places API (New) and server IPs where practical.
4. Add this to the project-root `.env`:
   `GOOGLE_MAPS_API_KEY=your_google_maps_platform_key`
5. Restart the server.

The key is read by the server only; it is not embedded in browser JavaScript. Google Places photo URIs and photo resource names are fetched fresh and are not written into SQLite. Display photo author attribution when returned, and link the business to Google Maps.

Google Maps Platform usage may incur charges depending on current pricing, quotas, and billing configuration. Check the official documentation and billing console before production use.

## Update
- Stop the old server with Control+C.
- Extract this project into a new folder.
- Copy `.env` and `data/rakushoku-users.sqlite` from the old project.
- Run `npm install` and `npm start`.
