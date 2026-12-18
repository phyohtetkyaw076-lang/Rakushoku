# v3.12.13 – Food photo matching fix

- Added explicit dish keywords for yakisoba, teriyaki chicken rice bowl, and karaage.
- Prioritizes trusted dish-name mappings over generated free-form image keywords.
- Rejects Pixabay results tagged with people, chefs, kitchens, restaurants, shops, or market scenes.
- Requires at least one dish-specific tag match. If no suitable photo is found, the server returns no Pixabay image so the app uses its bundled fallback instead of showing an unrelated photo.

After replacing the project folder, keep your own `.env` file and restart the server. A hard refresh may be needed to clear browser-cached images.
