# Rakushoku v3.9.6 — English Pixabay Search / Japanese UI

- Pixabay image searches now use English food keywords rather than Japanese recipe names.
- Added mappings for common Japanese dishes including salmon set meal, pork ginger, kitsune udon, oyakodon, tonkatsu, sukiyaki, ramen, sushi, curry, tempura, yakitori, onigiri, gyoza and more.
- Existing Japanese dish names, descriptions and recipe content are not changed; English keywords are used only for image search.
- Search tries up to three English keyword variants, with each Pixabay query limited to 100 characters.
- Pixabay image result matching is more tolerant of sparse tags to avoid rejecting every usable result.

## Update
1. Stop the server with Control+C.
2. Extract this ZIP to a new folder.
3. Copy your existing `.env` into the project root.
4. Copy `data/rakushoku-users.sqlite` from the old project into the new `data/` folder to preserve accounts.
5. Run `npm install` and `npm start`.

The Pixabay API still requires a valid `PIXABAY_API_KEY` and is subject to Pixabay's API limits and result availability.
