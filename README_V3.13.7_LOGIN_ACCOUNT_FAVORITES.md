# 楽食 v3.13.7 – Login, Profile Photo & Favorite Foods

## Added
- Dedicated `/login.html` page with login and account registration.
- Dedicated `/account.html` page with profile editing, profile photo upload, favorite foods, and saved restaurants.
- Profile photo upload supports JPG, PNG, and WebP up to 2 MB. Photos are stored in `public/uploads/` and the URL is saved in the local SQLite user database.
- Existing databases are migrated automatically with an `avatar_url` column.
- Food recommendation/library cards now include a Save button. Saving requires login and stores the food privately for the signed-in account.
- Existing favorite-food and favorite-restaurant records remain in SQLite.

## Run
```bash
node server.js
```
Open `http://localhost:3000`, `/login.html`, or `/account.html`.

## Notes
- Keep the existing `.env` file and `data/rakushoku-users.sqlite` when updating an existing installation.
- Profile photos are stored locally in `public/uploads/`; back up this folder along with the SQLite database.
- No new API key or paid service is required for login, profile photos, or food favorites.
