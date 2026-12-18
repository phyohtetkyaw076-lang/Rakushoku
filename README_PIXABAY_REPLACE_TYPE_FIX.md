# Rakushoku v3.9.7 — Pixabay keyword TypeError fix

Fixed `Cannot read properties of undefined (reading 'replace')` in the English Pixabay keyword builder.

- Candidate keywords are now type-checked and empty values removed before whitespace normalization.
- Missing/invalid image input is normalized to an empty object.
- Ingredients are checked to be an array before mapping.
- Existing English keyword mapping and Japanese UI/recipe output remain unchanged.

Update:
1. Stop server with Control+C.
2. Extract this ZIP into a new folder.
3. Copy the existing `.env` into the project root.
4. Copy `data/rakushoku-users.sqlite` into the new `data/` folder to preserve accounts.
5. Run `npm install` then `npm start`.
