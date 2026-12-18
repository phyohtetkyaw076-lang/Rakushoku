Rakushoku – Daily One-Pick Weather Recommendation

Updates in this build:
- The home page shows ONE daily recommended dish.
- The recommendation cache is separated by Japan-local date, meal period, approximate location, weather, temperature, budget, and preference.
- Current weather and temperature come from the existing Open-Meteo weather endpoint.
- Gemini is the recommended free-tier AI provider; Groq is an optional provider fallback when configured.
- The AI suggests a suitable dish. The app then searches public TheMealDB recipe data and Wikimedia Commons images.
- This free-tier setup does not use Google Search grounding and should not be described as a full live web search.
- If AI is unavailable or no key is configured, a deterministic local catalogue fallback is used.
- Discovered foods and recipe details are stored locally.
- Food image crop/height is fixed for consistent alignment on desktop and mobile.
- Existing restaurant search, Overpass providers, weather endpoint and recipe detail modal are preserved.

Important limitation:
AI-generated recipes are not independently verified unless a structured recipe is found from TheMealDB or optional Spoonacular. Nutrition and price values are estimates and should not be treated as verified facts.

Run: npm install && npm start
Keep your existing .env file. See README_INTERNET_AI_FOOD_DISCOVERY.md for API setup.
