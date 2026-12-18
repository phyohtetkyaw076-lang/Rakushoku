import "dotenv/config";

import express from "express";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash, scryptSync, timingSafeEqual } from "node:crypto";

import fs from "node:fs/promises";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { execFile } from "node:child_process";

import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();

const rawPort = String(process.env.PORT ?? "").trim();
const parsedPort = rawPort === "" ? 3000 : Number(rawPort);
const PORT = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort < 65536
  ? parsedPort
  : 3000;

const APP_VERSION = "3.14.0";

const DATA_DIR = path.join(__dirname, "data");

const CACHE_FILE = path.join(DATA_DIR, "cache.json");
const AUTH_DB_FILE = path.join(DATA_DIR, "rakushoku-users.sqlite");
await fs.mkdir(DATA_DIR, { recursive: true });
const authDb = new DatabaseSync(AUTH_DB_FILE);
authDb.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    avatar_url TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS favorite_foods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    food_key TEXT NOT NULL,
    name_ja TEXT NOT NULL,
    image_url TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, food_key)
  );
  CREATE TABLE IF NOT EXISTS favorite_places (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    place_id TEXT NOT NULL,
    name TEXT NOT NULL,
    address TEXT,
    google_maps_uri TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, place_id)
  );
`);
// Safe migration for existing local databases created before profile photos.
try { authDb.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT"); } catch (error) {
  if (!String(error.message).includes("duplicate column")) throw error;
}
const UPLOAD_DIR = path.join(__dirname, "public", "uploads");
await fs.mkdir(UPLOAD_DIR, { recursive: true });
const SESSION_COOKIE = "rakushoku_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const loginAttempts = new Map();
const hashToken = token => createHash("sha256").update(token).digest("hex");
const hashPassword = (password, salt) => scryptSync(password, salt, 64).toString("hex");
function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secure}`);
}
function clearSessionCookie(res) {
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}
function requestCookie(req, name) {
  const raw = req.headers.cookie || "";
  const part = raw.split(";").map(v => v.trim()).find(v => v.startsWith(`${name}=`));
  return part ? decodeURIComponent(part.slice(name.length + 1)) : "";
}
function currentUser(req) {
  const token = requestCookie(req, SESSION_COOKIE);
  if (!token) return null;
  const session = authDb.prepare("SELECT user_id, expires_at FROM sessions WHERE token_hash = ?").get(hashToken(token));
  if (!session || session.expires_at < Date.now()) {
    authDb.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
    return null;
  }
  return authDb.prepare("SELECT id, name, email, avatar_url AS avatarUrl, created_at AS createdAt FROM users WHERE id = ?").get(session.user_id) || null;
}
function publicUser(user) {
  return user ? { id: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl || null, createdAt: user.createdAt } : null;
}

app.disable("x-powered-by");

app.use(express.json({ limit: "3mb" }));

app.use(express.static(path.join(__dirname, "public"), {

  etag: true,

  maxAge: process.env.NODE_ENV === "production" ? "1h" : 0

}));

// Only endpoints listed by the OpenStreetMap Overpass directory as global

// public instances and usable without a key are enabled by default.

// Extra endpoints (for example a user's NextGIS key) can be supplied in .env.

const DEFAULT_OVERPASS_ENDPOINTS = [

  "https://overpass.private.coffee/api/interpreter",

  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",

  "https://overpass-api.de/api/interpreter",

  "https://overpass.kumi.systems/api/interpreter"

];

// overpass.ch is an optional keyed provider. Its documented endpoint puts the

// API key in the URL; keep the key in .env and never expose the full URL.

const overpassChKey = String(process.env.OVERPASS_CH_KEY || "").trim();

const overpassChEndpoint = overpassChKey

  ? `https://api.overpass.ch/v1/${encodeURIComponent(overpassChKey)}/interpreter`

  : null;

const configured = String(process.env.OVERPASS_ENDPOINTS || "")

  .split(",").map(s => s.trim()).filter(Boolean);

const overpassEndpoints = [...new Set([

  ...(overpassChEndpoint ? [overpassChEndpoint] : []),

  ...configured,

  ...DEFAULT_OVERPASS_ENDPOINTS

])];

const REQUEST_TIMEOUT_MS = Math.max(10000, Number(process.env.OVERPASS_TIMEOUT_MS) || 25000);

const MIN_SEARCH_INTERVAL_MS = Math.max(1000, Number(process.env.MIN_SEARCH_INTERVAL_MS) || 1200);

const CACHE_TTL_MS = Math.max(60000, Number(process.env.CACHE_TTL_HOURS || 24) * 60 * 60 * 1000);

const STALE_TTL_MS = Math.max(CACHE_TTL_MS, Number(process.env.STALE_CACHE_DAYS || 7) * 24 * 60 * 60 * 1000);

const MAX_CACHE_ENTRIES = 500;

const categoryFilters = {

  all: '["amenity"~"restaurant|fast_food|cafe"]',

  ramen: '["cuisine"~"ramen",i]',

  sushi: '["cuisine"~"sushi",i]',

  curry: '["cuisine"~"curry",i]',

  yakiniku: '["cuisine"~"yakiniku|korean|barbecue",i]',

  cafe: '["amenity"="cafe"]',

  fast_food: '["amenity"="fast_food"]'

};

let diskCache = {};

let cacheWrite = Promise.resolve();

let lastOverpassRequestAt = 0;

let lastGeocodeAt = 0;

let overpassCursor = 0;

const inFlight = new Map();

const endpointCooldownUntil = new Map();

const ipWindows = new Map();

let lastSuccessfulProvider = null;

let lastProviderSuccessAt = null;

async function loadCache() {

  await fs.mkdir(DATA_DIR, { recursive: true });

  try {

    const parsed = JSON.parse(await fs.readFile(CACHE_FILE, "utf8"));

    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) diskCache = parsed;

  } catch (error) {

    if (error.code !== "ENOENT") console.warn("Cache file could not be read; starting empty.");

  }

}

function persistCache() {

  cacheWrite = cacheWrite.then(async () => {

    const temp = `${CACHE_FILE}.tmp`;

    await fs.writeFile(temp, JSON.stringify(diskCache), "utf8");

    await fs.rename(temp, CACHE_FILE);

  }).catch(error => console.warn("Cache persistence failed:", error.message));

  return cacheWrite;

}

function cacheRead(key) {

  const item = diskCache[key];

  if (!item) return { fresh: null, stale: null };

  const age = Date.now() - item.savedAt;

  if (age <= CACHE_TTL_MS) return { fresh: item.value, stale: item.value };

  if (age <= STALE_TTL_MS) return { fresh: null, stale: item.value };

  delete diskCache[key];

  return { fresh: null, stale: null };

}

async function cacheWriteValue(key, value) {

  diskCache[key] = { savedAt: Date.now(), value };

  const keys = Object.keys(diskCache);

  if (keys.length > MAX_CACHE_ENTRIES) {

    keys.sort((a, b) => (diskCache[a]?.savedAt || 0) - (diskCache[b]?.savedAt || 0));

    for (const oldKey of keys.slice(0, keys.length - MAX_CACHE_ENTRIES)) delete diskCache[oldKey];

  }

  await persistCache();

}

function validCoordinates(lat, lon) {

  return Number.isFinite(lat) && Number.isFinite(lon) &&

    Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

}

function distanceKm(lat1, lon1, lat2, lon2) {

  const rad = n => n * Math.PI / 180;

  const dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);

  const a = Math.sin(dLat / 2) ** 2 +

    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;

  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function waitForProviderSlot(kind) {

  const now = Date.now();

  const last = kind === "geo" ? lastGeocodeAt : lastOverpassRequestAt;

  const wait = Math.max(0, MIN_SEARCH_INTERVAL_MS - (now - last));

  if (wait) await sleep(wait);

  if (kind === "geo") lastGeocodeAt = Date.now();

  else lastOverpassRequestAt = Date.now();

}

function identifyClient(req) {

  return req.ip || req.socket.remoteAddress || "unknown";

}

app.use("/api", (req, res, next) => {

  const now = Date.now(), ip = identifyClient(req);

  const record = ipWindows.get(ip) || { start: now, count: 0 };

  if (now - record.start > 60_000) { record.start = now; record.count = 0; }

  record.count += 1;

  ipWindows.set(ip, record);

  if (record.count > 180) return res.status(429).json({ error: "リクエストが集中しています。少し待ってから再試行してください。" });

  next();

});

async function fetchJson(url, options = {}, timeoutMs = 12000) {

  const controller = new AbortController();

  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {

    const response = await fetch(url, {

      ...options, signal: controller.signal,

      headers: {

        "User-Agent": "RakushokuRestaurantFinder/3.0 (OpenStreetMap-powered student project)",

        ...(options.headers || {})

      }

    });

    return response;

  } finally { clearTimeout(timer); }

}

// Open-Meteo workaround: this Mac can reach the API with system curl, while
// Node's Undici/https requests time out after TLS. Use curl only for weather;
// all other API requests continue to use fetchJson().
async function fetchOpenMeteoJson(url, timeoutMs = 15000) {
  const timeoutSeconds = Math.max(5, Math.ceil(timeoutMs / 1000));
  const { stdout } = await execFileAsync("curl", [
    "-4",
    "--noproxy", "*",
    "--http1.1",
    "--fail",
    "--silent",
    "--show-error",
    "--connect-timeout", String(timeoutSeconds),
    "--max-time", String(timeoutSeconds),
    "--header", "Accept: application/json",
    "--user-agent", `RakushokuFoodGuide/${APP_VERSION}`,
    url.toString()
  ], {
    encoding: "utf8",
    timeout: timeoutMs + 2000,
    maxBuffer: 1024 * 1024
  });

  try {
    return JSON.parse(stdout);
  } catch {
    throw new Error("Open-Meteo returned invalid JSON");
  }
}

function endpointCooldown(endpoint, status, retryAfterHeader = null) {

  let delay = status === 429 ? 60_000 : 30_000;

  if (retryAfterHeader) {

    const seconds = Number(retryAfterHeader);

    const dateDelay = Date.parse(retryAfterHeader) - Date.now();

    const parsed = Number.isFinite(seconds) && seconds > 0

      ? seconds * 1000

      : (Number.isFinite(dateDelay) && dateDelay > 0 ? dateDelay : 0);

    if (parsed > 0) delay = Math.max(delay, Math.min(parsed, 15 * 60_000));

  }

  endpointCooldownUntil.set(endpoint, Date.now() + delay);

}

async function queryOverpass(query) {

  const errors = [];

  const ordered = overpassEndpoints.map((_, i) =>

    overpassEndpoints[(overpassCursor + i) % overpassEndpoints.length]

  );

  for (const endpoint of ordered) {

    const coolingUntil = endpointCooldownUntil.get(endpoint) || 0;

    if (coolingUntil > Date.now()) {

      errors.push(`${new URL(endpoint).host}:cooldown`);

      continue;

    }

    await waitForProviderSlot("overpass");

    try {

      const response = await fetchJson(endpoint, {

        method: "POST",

        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },

        body: new URLSearchParams({ data: query })

      }, REQUEST_TIMEOUT_MS);

      if (!response.ok) {

        endpointCooldown(endpoint, response.status, response.headers.get("retry-after"));

        errors.push(`${new URL(endpoint).host}:HTTP${response.status}`);

        continue;

      }

      const data = await response.json();

      if (!Array.isArray(data.elements) || data.remark) {

        endpointCooldown(endpoint, 503);

        errors.push(`${new URL(endpoint).host}:invalid-or-incomplete-response`);

        continue;

      }

      overpassCursor = (overpassEndpoints.indexOf(endpoint) + 1) % overpassEndpoints.length;

      lastSuccessfulProvider = new URL(endpoint).host;

      lastProviderSuccessAt = new Date().toISOString();

      return { elements: data.elements, provider: lastSuccessfulProvider };

    } catch (error) {

      endpointCooldown(endpoint, 0);

      errors.push(`${new URL(endpoint).host}:${error.name === "AbortError" ? "timeout" : error.message}`);

    }

  }

  throw new Error(errors.join(", ") || "No Overpass endpoint available");

}

const FOOD_FILE = path.join(DATA_DIR, "foods.json");

const DAILY_RECOMMENDATION_FILE = path.join(DATA_DIR, "daily-recommendations.json");

let dailyRecommendationCache = {};

let foodCatalog = [];

async function loadFoods() {

  try {

    const parsed = JSON.parse(await fs.readFile(FOOD_FILE, "utf8"));

    if (Array.isArray(parsed)) foodCatalog = parsed;

  } catch (error) {

    console.warn("Food catalogue could not be loaded:", error.message);
    foodCatalog = [];

    // Keep the app usable if foods.json is accidentally missing.
    try {
      const discovered = JSON.parse(await fs.readFile(path.join(DATA_DIR, "discovered-foods.json"), "utf8"));
      if (Array.isArray(discovered)) foodCatalog = discovered;
    } catch (fallbackError) {
      console.warn("Discovered food fallback could not be loaded:", fallbackError.message);
    }

  }

  try {

    dailyRecommendationCache = JSON.parse(await fs.readFile(DAILY_RECOMMENDATION_FILE, "utf8"));

    if (!dailyRecommendationCache || typeof dailyRecommendationCache !== "object") dailyRecommendationCache = {};

  } catch { dailyRecommendationCache = {}; }

}

function tokyoDateKey() {

  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

}

async function saveDailyRecommendationCache() {

  const cutoff = new Date(Date.now() - 8 * 86400000);

  for (const [key, value] of Object.entries(dailyRecommendationCache)) {

    if (!value?.createdAt || new Date(value.createdAt) < cutoff) delete dailyRecommendationCache[key];

  }

  await fs.mkdir(DATA_DIR, { recursive: true });

  await fs.writeFile(DAILY_RECOMMENDATION_FILE, JSON.stringify(dailyRecommendationCache, null, 2));

}

function mealForNow(date = new Date()) {

  const hour = Number(new Intl.DateTimeFormat("en-US", {

    hour: "2-digit", hour12: false, timeZone: "Asia/Tokyo"

  }).format(date));

  if (hour >= 5 && hour < 10) return "breakfast";

  if (hour >= 10 && hour < 16) return "lunch";

  return "dinner";

}

function weatherGroup(code, temperature) {

  if ([71, 73, 75, 77, 85, 86].includes(Number(code))) return "snowy";

  if ([51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99].includes(Number(code))) return "rainy";

  if (Number(temperature) >= 27) return "clear";

  if ([2, 3, 45, 48].includes(Number(code))) return "cloudy";

  return "clear";

}

function localFoodRecommendation({ meal, weather, budget, excludeIds = [], excludeNames = [] }) {

  const mealType = ["breakfast", "lunch", "dinner"].includes(meal) ? meal : mealForNow();
  const excluded = new Set(excludeIds.map(value => String(value).toLowerCase()));
  const excludedNames = new Set(excludeNames.map(value => normalizeDishName(value)));
  const limit = Number(budget) > 0 ? Number(budget) : 10000;
  const mealFoods = foodCatalog.filter(food => food.mealTypes.includes(mealType));
  const available = mealFoods.filter(food =>
    !excluded.has(String(food.id).toLowerCase()) &&
    !excludedNames.has(normalizeDishName(food.name || "")) &&
    !excludedNames.has(normalizeDishName(food.nameJa || ""))
  );
  const budgetFoods = available.filter(food => food.budget <= limit);
  const weatherFoods = budgetFoods.filter(food => food.weather.includes(weather) || weather === "clear");
  const pool = weatherFoods.length ? weatherFoods : budgetFoods.length ? budgetFoods : available.length ? available : mealFoods.filter(food =>
    !excluded.has(String(food.id).toLowerCase()) &&
    !excludedNames.has(normalizeDishName(food.name || "")) &&
    !excludedNames.has(normalizeDishName(food.nameJa || ""))
  );
  const safePool = pool.length ? pool : mealFoods;
  // Use the Japan-local calendar day as a rotation index. The previous YYYYMMDD
  // arithmetic could select the same item on consecutive days and repeatedly
  // return the same item for every refresh. Epoch-day rotation guarantees that
  // adjacent days advance to a different catalogue item when the pool has 2+ items.
  const [year, month, day] = tokyoDateKey().split("-").map(Number);
  const utcDay = Math.floor(Date.UTC(year, month - 1, day) / 86400000);
  const weatherOffset = ({ clear: 0, cloudy: 1, rainy: 2, snowy: 3 })[weather] || 0;
  const mealOffset = ({ breakfast: 0, lunch: 2, dinner: 4 })[mealType] || 0;
  const rotationIndex = ((utcDay + weatherOffset + mealOffset + excludeIds.length + excludeNames.length) % Math.max(safePool.length, 1));
  const chosen = safePool[rotationIndex] || mealFoods[0] || foodCatalog[0];
  return { ...chosen, meal: mealType, recommendationReason: chosen.reason, recommendationSource: "local" };
}

const DISCOVERED_FOODS_FILE = path.join(DATA_DIR, "discovered-foods.json");

let discoveredFoods = [];

const recommendationInFlight = new Map();

async function loadDiscoveredFoods() {

  try {

    const parsed = JSON.parse(await fs.readFile(DISCOVERED_FOODS_FILE, "utf8"));

    if (Array.isArray(parsed)) discoveredFoods = parsed;

  } catch { discoveredFoods = []; }

}

async function saveDiscoveredFood(food) {

  const index = discoveredFoods.findIndex(item => item.id === food.id);

  if (index >= 0) discoveredFoods[index] = food;

  else discoveredFoods.unshift(food);

  discoveredFoods = discoveredFoods.slice(0, 200);

  await fs.mkdir(DATA_DIR, { recursive: true });

  await fs.writeFile(DISCOVERED_FOODS_FILE, JSON.stringify(discoveredFoods, null, 2));

}

function getFoodById(id) {

  const catalogFood = foodCatalog.find(item => item.id === id) || discoveredFoods.find(item => item.id === id);
  if (catalogFood) return catalogFood;

  // AI-generated recommendations are cached separately from the static food catalogue.
  // Resolve their IDs here so the "View recipe" button can open the generated recipe.
  for (const cached of Object.values(dailyRecommendationCache || {})) {
    const food = cached?.recommendation;
    if (food && String(food.id) === String(id)) return food;
  }
  return null;

}

function cleanText(value, max = 500) {

  return String(value ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

}

function responseText(response) {

  const chunks = [];

  for (const item of response?.output || []) {

    if (item.type === "message") {

      for (const part of item.content || []) if (part.type === "output_text" && part.text) chunks.push(part.text);

    }

  }

  return chunks.join("\n");

}

function extractJsonObject(text) {
  const cleaned = String(text || "")
    .replace(/^\s*```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();
  const first = cleaned.indexOf("{");
  if (first < 0) throw new Error("AI response did not contain a JSON object");

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = first; i < cleaned.length; i += 1) {
    const char = cleaned[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return cleaned.slice(first, i + 1);
    }
  }
  throw new Error("AI response contained an incomplete JSON object");
}

function parseJsonFromText(text) {
  const jsonText = extractJsonObject(text);
  try {
    return JSON.parse(jsonText);
  } catch (firstError) {
    const repaired = jsonText.replace(/,\s*([}\]])/g, "$1");
    try {
      return JSON.parse(repaired);
    } catch {
      const preview = jsonText.slice(0, 220).replace(/\s+/g, " ");
      throw new Error(`Gemini returned invalid JSON: ${firstError.message}; response preview: ${preview}`);
    }
  }
}

function validateGeneratedFood(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Gemini JSON must be an object");
  }
  const name = cleanText(value.name || value.nameJa || "", 140);
  if (!name) throw new Error("Gemini JSON is missing the dish name (name/nameJa)");
  if (value.ingredients !== undefined && !Array.isArray(value.ingredients)) {
    throw new Error("Gemini JSON field ingredients must be an array");
  }
  if (value.steps !== undefined && !Array.isArray(value.steps)) {
    throw new Error("Gemini JSON field steps must be an array");
  }
  return value;
}

function collectWebResults(response) {

  const results = [];

  for (const item of response?.output || []) {

    if (item.type === "web_search_call" && Array.isArray(item.results)) results.push(...item.results);

  }

  return results;

}

function collectTextSources(response) {

  const sources = [];

  for (const item of response?.output || []) {

    if (item.type !== "message") continue;

    for (const part of item.content || []) {

      for (const annotation of part.annotations || []) {

        if (annotation.type === "url_citation" && annotation.url) {

          sources.push({ title: cleanText(annotation.title || annotation.url, 140), url: annotation.url, type: "web-recipe-source" });

        }

      }

    }

  }

  return [...new Map(sources.map(source => [source.url, source])).values()].slice(0, 8);

}

const FOOD_IMAGE_CACHE_FILE = path.join(__dirname, "data", "food-image-cache.json");
const foodImageMemoryCache = new Map();

function foodImageQueries(input = {}) {
  const ja = cleanText(input.nameJa || "", 100);
  const en = cleanText(input.name || "", 100);
  const known = [
    [/肉じゃが|nikujaga/i, ["nikujaga Japanese meat potato stew", "Japanese beef potato stew"]],
    [/親子丼|oyakodon/i, ["oyakodon Japanese chicken egg rice bowl"]],
    [/牛丼|gyudon/i, ["gyudon Japanese beef rice bowl"]],
    [/カツ丼|katsudon/i, ["katsudon Japanese pork cutlet egg rice bowl"]],
    [/味噌汁|みそ汁|miso soup/i, ["Japanese miso soup"]],
    [/お好み焼き|okonomiyaki/i, ["Japanese okonomiyaki savory pancake"]],
    [/焼きそば|yakisoba/i, ["Japanese yakisoba noodles"]],
    [/唐揚げ|からあげ|karaage/i, ["Japanese karaage fried chicken"]],
    [/天ぷら|tempura/i, ["Japanese tempura"]],
    [/すき焼き|sukiyaki/i, ["Japanese sukiyaki beef hot pot"]],
    [/ラーメン|ramen/i, ["Japanese ramen noodle soup"]],
    [/寿司|すし|sushi/i, ["Japanese sushi"]],
    [/カレー|curry/i, ["Japanese curry rice"]],
    [/おにぎり|onigiri/i, ["Japanese onigiri rice balls"]]
  ];
  const matched = known.find(([pattern]) => pattern.test(`${ja} ${en}`));
  const candidates = [
    ...(matched ? matched[1] : []),
    ja ? `${ja} 料理` : "",
    ja ? `${ja} food` : "",
    en ? `${en} Japanese food` : "",
    en
  ];
  return [...new Set(candidates.map(q => q.trim()).filter(Boolean))].slice(0, 4);
}

async function readFoodImageCache() {
  try {
    const raw = await fs.readFile(FOOD_IMAGE_CACHE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    for (const [key, value] of Object.entries(parsed)) foodImageMemoryCache.set(key, value);
  } catch { /* cache is optional */ }
}

async function saveFoodImageCache(key, value) {
  foodImageMemoryCache.set(key, value);
  try {
    await fs.mkdir(path.dirname(FOOD_IMAGE_CACHE_FILE), { recursive: true });
    const data = Object.fromEntries(foodImageMemoryCache.entries());
    await fs.writeFile(FOOD_IMAGE_CACHE_FILE, JSON.stringify(data, null, 2), "utf8");
  } catch (error) {
    console.warn("Food image cache could not be saved:", cleanText(error.message, 160));
  }
}

async function searchWikimediaFoodImage(foodName) {
  const queries = Array.isArray(foodName) ? foodName : [foodName];
  for (const query of queries) {
    const url = new URL("https://commons.wikimedia.org/w/api.php");
    url.search = new URLSearchParams({
      action: "query", generator: "search", gsrsearch: `${query} filetype:bitmap`,
      gsrnamespace: "6", gsrlimit: "12", prop: "imageinfo",
      iiprop: "url|extmetadata", iiurlwidth: "1200", format: "json", origin: "*"
    });
    try {
      const response = await fetchJson(url, { headers: { Accept: "application/json" } }, 12000);
      if (!response.ok) continue;
      const data = await response.json();
      const pages = Object.values(data.query?.pages || {});
      const terms = query.toLowerCase().split(/[^a-z0-9\u3040-\u30ff\u3400-\u9fff]+/i).filter(t => t.length > 1);
      const ranked = pages.map(page => {
        const info = page.imageinfo?.[0];
        const title = String(page.title || "").toLowerCase();
        const score = terms.filter(term => title.includes(term)).length;
        return { page, info, score };
      }).filter(x => x.info?.thumburl || x.info?.url).sort((a,b) => b.score-a.score);
      const best = ranked[0];
      if (!best) continue;
      const info = best.info;
      const meta = info.extmetadata || {};
      return {
        url: info.thumburl || info.url, originalUrl: info.url,
        title: cleanText(best.page.title, 160),
        sourceUrl: info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(best.page.title.replaceAll(" ", "_"))}`,
        author: cleanText(meta.Artist?.value || meta.Credit?.value || "Unknown", 180),
        license: cleanText(meta.LicenseShortName?.value || meta.UsageTerms?.value || "See source page", 80),
        attribution: cleanText(meta.AttributionRequired?.value || "", 100),
        source: "Wikimedia Commons"
      };
    } catch (error) {
      console.warn("Wikimedia image search failed:", cleanText(error.message, 160));
    }
  }
  return null;
}

async function searchOpenverseFoodImage(queries) {
  for (const query of queries) {
    const url = new URL("https://api.openverse.org/v1/images/");
    url.search = new URLSearchParams({ q: query, page_size: "20", mature: "false" });
    try {
      const response = await fetchJson(url, { headers: { Accept: "application/json" } }, 12000);
      if (!response.ok) continue;
      const data = await response.json();
      const results = Array.isArray(data.results) ? data.results : [];
      const tokens = query.toLowerCase().split(/[^a-z0-9\u3040-\u30ff\u3400-\u9fff]+/i).filter(t => t.length > 2);
      const ranked = results.map(item => {
        const text = `${item.title || ""} ${item.tags?.map(t => t.name).join(" ") || ""} ${item.description || ""}`.toLowerCase();
        const score = tokens.filter(token => text.includes(token)).length;
        return { item, score };
      }).filter(x => x.item.thumbnail && x.score > 0).sort((a,b) => b.score-a.score);
      const best = ranked[0]?.item;
      if (!best) continue;
      return {
        url: best.thumbnail, originalUrl: best.url,
        title: cleanText(best.title || query, 160),
        sourceUrl: best.foreign_landing_url || best.detail_url || "https://openverse.org/",
        author: cleanText(best.creator || "Unknown", 180),
        license: cleanText(best.license || "See source page", 80),
        attribution: cleanText(best.attribution || "", 200),
        source: "Openverse"
      };
    } catch (error) {
      console.warn("Openverse image search failed:", cleanText(error.message, 160));
    }
  }
  return null;
}

async function searchTheMealDb(foodName) {

  const key = String(process.env.MEALDB_API_KEY || "1").trim();

  const url = `https://www.themealdb.com/api/json/v1/${encodeURIComponent(key)}/search.php?s=${encodeURIComponent(foodName)}`;

  const response = await fetchJson(

  url,

  { headers: { "x-api-key": key } },

  12000

);

  if (!response.ok) throw new Error(`TheMealDB HTTP ${response.status}`);

  const data = await response.json();

  const meal = data.meals?.[0];

  if (!meal) return null;

  const ingredients = [];

  for (let i = 1; i <= 20; i++) {

    const name = cleanText(meal[`strIngredient${i}`], 100);

    const amount = cleanText(meal[`strMeasure${i}`], 80);

    if (name) ingredients.push({ name, amount });

  }

  const steps = cleanText(meal.strInstructions, 5000).split(/\r?\n|(?<=[.!?])\s+/).map(x => x.trim()).filter(Boolean).slice(0, 14);

  return {

    title: cleanText(meal.strMeal, 140),

    image: meal.strMealThumb || "",

    ingredients,

    steps,

    source: meal.strSource || `https://www.themealdb.com/meal/${meal.idMeal}`,

    sourceName: "TheMealDB",

    category: cleanText(meal.strCategory, 60),

    area: cleanText(meal.strArea, 60)

  };

}

async function searchSpoonacularRecipe(foodName, searchQuery = "") {

  const key = String(process.env.SPOONACULAR_API_KEY || "").trim();

  if (!key) return null;

  const headers = { "x-api-key": key };

  const queries = [...new Set([searchQuery, foodName]

    .map(value => cleanText(value || "", 140))

    .filter(Boolean))];

  const normalize = value => String(value || "")

    .toLowerCase()

    .normalize("NFKD")

    .replace(/[^a-z0-9\s]/g, " ")

    .replace(/\s+/g, " ")

    .trim();

  const dishTokens = normalize(foodName).split(" ").filter(token => token.length > 2 &&

    !["the", "and", "with", "pork", "chicken", "beef", "japanese", "style"].includes(token));

  const candidates = new Map();

  for (const query of queries) {

    const url = new URL("https://api.spoonacular.com/recipes/complexSearch");

    url.search = new URLSearchParams({ query, number: "5", addRecipeInformation: "true" });

    const response = await fetchJson(url, { headers }, 12000);

    if (!response.ok) {

      const detail = await response.text().catch(() => "");

      throw new Error(`Spoonacular search HTTP ${response.status}: ${detail.slice(0, 300)}`);

    }

    const data = await response.json();

    for (const recipe of data.results || []) {

      if (recipe?.id) candidates.set(recipe.id, recipe);

    }

  }

  if (!candidates.size) return null;

  // Do not treat a merely similar broad result (e.g. grilled pork) as the

  // requested named dish. Only accept a title that contains a meaningful

  // part of the requested dish name.

  const ranked = [...candidates.values()].map(recipe => {

    const title = normalize(recipe.title);

    const matched = dishTokens.filter(token => title.includes(token));

    return { recipe, score: dishTokens.length ? matched.length / dishTokens.length : 0 };

  }).sort((a, b) => b.score - a.score);

  const best = ranked[0];

  if (!best || best.score < 0.5) {

    console.info(`Spoonacular: no sufficiently close title match for "${foodName}" (${candidates.size} candidates checked).`);

    return null;

  }

  const infoUrl = new URL(`https://api.spoonacular.com/recipes/${best.recipe.id}/information`);

  const infoResponse = await fetchJson(infoUrl, { headers }, 12000);

  if (!infoResponse.ok) {

    const detail = await infoResponse.text().catch(() => "");

    throw new Error(`Spoonacular detail HTTP ${infoResponse.status}: ${detail.slice(0, 300)}`);

  }

  const info = await infoResponse.json();

  const ingredients = (info.extendedIngredients || []).map(item => ({

    name: cleanText(item.name, 100),

    amount: cleanText(item.original || item.amount, 120)

  })).filter(item => item.name);

  const steps = (info.analyzedInstructions || [])

    .flatMap(group => group.steps || [])

    .map(item => cleanText(item.step, 500))

    .filter(Boolean);

  if (!ingredients.length || !steps.length) {

    console.info(`Spoonacular: recipe "${info.title}" did not include complete ingredient and step data.`);

    return null;

  }

  return {

    title: cleanText(info.title, 140),

    image: info.image || "",

    ingredients,

    steps,

    source: info.sourceUrl || info.spoonacularSourceUrl || "https://spoonacular.com/",

    sourceName: "Spoonacular"

  };

}

function normalizeDishName(value) {
  return cleanText(value, 100)
    .toLowerCase()
    .replace(/[\\s　・、。！!？?（）()「」『』【】［］\\-ー]/g, "");
}

function recentDishNames(meal, limit = 15) {
  const records = [];
  // Persistent discovery history.
  for (const food of Array.isArray(discoveredFoods) ? discoveredFoods : []) {
    if (meal && Array.isArray(food.mealTypes) && food.mealTypes.length && !food.mealTypes.includes(meal)) continue;
    records.push({
      name: food.nameJa || food.name || "",
      date: food.discoveredAt || food.createdAt || ""
    });
  }
  // Daily recommendation cache is also history, so rotation still works when
  // discovered-foods.json was not copied to a fresh project folder.
  for (const cached of Object.values(dailyRecommendationCache || {})) {
    if (meal && cached?.meal && cached.meal !== meal) continue;
    const food = cached?.recommendation;
    if (!food) continue;
    records.push({
      name: food.nameJa || food.name || "",
      date: cached.createdAt || food.discoveredAt || ""
    });
  }
  const seen = new Set();
  return records
    .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
    .map(item => cleanText(item.name, 100))
    .filter(name => {
      const key = normalizeDishName(name);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}

function aiPromptForFood({ date, meal, weather, temperature, weatherCode, budget, preference, excludeNames = [] }) {
  const recentNames = [...new Set([
    ...recentDishNames(meal, 15),
    ...excludeNames.map(value => cleanText(value, 100)).filter(Boolean)
  ])];
  const avoidText = recentNames.length ? recentNames.join("、") : "なし";

  return `You are the Japanese-language recipe assistant for Rakushoku, a Japan-focused food guide.\\n` +
    `Choose ONE real, commonly known Japanese or Japan-friendly ${meal} dish suitable for ${date}. Weather: ${weather}; temperature: ${temperature ?? "unknown"} C; weather code: ${weatherCode ?? "unknown"}; budget limit: JPY ${budget}; preference: ${preference || "no preference"}.\\n` +
    `IMPORTANT LANGUAGE RULE: Write the entire response in natural, easy-to-understand Japanese. Do not use English for any user-facing text. Use Japanese dish names in both name and nameJa (for example, name: "親子丼", nameJa: "親子丼"). Write description, recommendationReason, difficulty, every ingredient name and amount, and every cooking step in Japanese. Use Japanese measurements such as g, ml, 大さじ, 小さじ, 個, and 枚. Use clear Japanese instructions suitable for an international student living in Japan.\\n` +
    `Prefer a practical dish made with ingredients commonly available at Japanese supermarkets.\\n` +
    `IMPORTANT VARIETY RULE: Do NOT recommend any dish in this recent history: ${avoidText}. Choose a clearly different dish, not a renamed version or minor variation. If the list is non-empty, every listed dish is forbidden for this recommendation.\\n` +
    `Return ONLY valid JSON with keys: name (Japanese), nameJa (Japanese), description (Japanese), recommendationReason (Japanese), minutes (number or null), calories (number or null), budget (number or null), difficulty (Japanese), ingredients (array of {name: Japanese, amount: Japanese}), steps (array of Japanese strings), searchQuery (short Japanese dish name plus common English food keyword if useful for image search).\\n` +
    `Do not invent a recipe website URL, image URL, citations, nutrition facts, or claim that you searched a website. If exact nutrition or cost is unknown, return null. Give a complete practical home-cooking recipe with clear ingredient quantities and numbered cooking actions. Keep the estimated budget at or below ${budget} JPY when possible.`;

}

async function generateWithGemini(prompt) {
  const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured");

  const model = String(process.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  let lastError;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const retryInstruction = attempt === 2
      ? "\n\nRETRY: Your previous response could not be parsed as JSON. Return one complete JSON object only. Use double quotes for every property name and string, escape embedded quotes, do not add Markdown fences or comments, and do not include trailing commas. Ensure ingredients and steps are arrays."
      : "";
    try {
      const response = await fetchJson(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: `${prompt}${retryInstruction}` }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: attempt === 1 ? 0.4 : 0.2,
            maxOutputTokens: 1800
          }
        })
      }, 45000);

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`Gemini API HTTP ${response.status}: ${detail.slice(0, 350)}`);
      }

      const data = await response.json();
      const candidate = data.candidates?.[0];
      const text = (candidate?.content?.parts || [])
        .map(part => part.text || "")
        .filter(Boolean)
        .join("\n");
      if (!text) {
        const reason = candidate?.finishReason || data.promptFeedback?.blockReason || "empty response";
        throw new Error(`Gemini returned no text (${reason})`);
      }

      const generated = validateGeneratedFood(parseJsonFromText(text));
      if (attempt === 2) console.info("Gemini food JSON recovered on retry.");
      return { generated, provider: "gemini", model };
    } catch (error) {
      lastError = error;
      console.warn(`Gemini food generation attempt ${attempt}/2 failed:`, error.message);
      if (/Gemini API HTTP (?:400|401|403|404|429)/i.test(error.message)) break;
    }
  }

  throw new Error(`Gemini food generation failed after JSON retry: ${lastError?.message || "unknown error"}`);
}

async function generateWithGroq(prompt) {

  const apiKey = String(process.env.GROQ_API_KEY || "").trim();

  if (!apiKey) throw new Error("GROQ_API_KEY is not configured");

  const model = String(process.env.GROQ_MODEL || "openai/gpt-oss-20b").trim();

  const response = await fetchJson("https://api.groq.com/openai/v1/chat/completions", {

    method: "POST",

    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },

    body: JSON.stringify({

      model,

      temperature: 0.6,

      max_completion_tokens: 2000,

      messages: [

        {

          role: "system",

          content: "You are Rakushoku's Japanese-language recipe assistant. Write ALL user-facing values in natural Japanese, including dish name, description, recommendation reason, difficulty, ingredient names/amounts, and cooking steps. Output exactly one valid JSON object, with no Markdown fences or extra text. Required keys: name, nameJa, description, recommendationReason, minutes, calories, budget, difficulty, ingredients, steps, searchQuery. Use JSON null for unknown numeric values. Never invent source URLs, image URLs, citations, or verified nutrition facts."

        },

        { role: "user", content: prompt + "\n\nReturn one complete JSON object only. Do not include Markdown, comments, or explanations." }

      ]

    })

  }, 45000);

  if (!response.ok) {

    const detail = await response.text().catch(() => "");

    throw new Error(`Groq API HTTP ${response.status}: ${detail.slice(0, 240)}`);

  }

  const data = await response.json();

  const text = data.choices?.[0]?.message?.content || "";

  if (!text.trim()) throw new Error("Groq returned an empty response");

  return { generated: validateGeneratedFood(parseJsonFromText(text)), provider: "groq", model };

}


async function generateSeedreamFoodImage({ name, nameJa, description, ingredients = [] }) {
  const apiKey = String(process.env.ARK_API_KEY || '').trim();
  if (!apiKey) throw new Error('ARK_API_KEY is not configured for Seedream image generation');

  const baseUrl = String(process.env.ARK_BASE_URL || 'https://ark.ap-southeast.bytepluses.com/api/v3').trim().replace(/\/$/, '');
  const model = String(process.env.ARK_MODEL_ID || 'dola-seedream-5-5-261028').trim();
  const prompt = [
    'Create one premium, photorealistic Japanese food photograph for a Japanese food discovery app.',
    `Dish: ${name || ''}. Japanese dish name: ${nameJa || ''}.`,
    `Description: ${description || ''}.`,
    `Ingredients: ${ingredients.slice(0, 8).join(', ')}.`,
    'Show the finished dish only, appetizing and realistic, on an appropriate Japanese plate or bowl.',
    'Natural restaurant food photography, soft directional light, detailed textures, close-up three-quarter angle.',
    'Landscape 4:3 composition. No people, no hands, no text, no logo, no watermark, no collage, no border.'
  ].join('\n');

  const response = await fetchJson(`${baseUrl}/images/generations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      prompt,
      size: '2K',
      response_format: 'url',
      watermark: false
    })
  }, 120000);

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Seedream image API HTTP ${response.status}: ${detail.slice(0, 500)}`);
  }

  const data = await response.json();
  const imageUrl = data.data?.[0]?.url;
  if (!imageUrl) throw new Error(`Seedream returned no image URL: ${JSON.stringify(data).slice(0, 400)}`);

  // BytePlus image URLs expire after 24 hours, so download and store them locally immediately.
  const imageResponse = await fetchJson(imageUrl, {}, 120000);
  if (!imageResponse.ok) throw new Error(`Could not download Seedream image: HTTP ${imageResponse.status}`);
  const contentType = imageResponse.headers.get('content-type') || 'image/jpeg';
  if (!/^image\//i.test(contentType)) throw new Error(`Seedream returned an unexpected content type: ${contentType}`);
  const extension = contentType.toLowerCase().includes('png') ? 'png'
    : contentType.toLowerCase().includes('webp') ? 'webp' : 'jpg';
  const imageDir = path.join(__dirname, 'public', 'generated-food-images');
  await fs.mkdir(imageDir, { recursive: true });
  const safeName = Buffer.from(`${name || 'food'}-${Date.now()}`).toString('hex').slice(0, 36);
  const filename = `${safeName}.${extension}`;
  await fs.writeFile(path.join(imageDir, filename), Buffer.from(await imageResponse.arrayBuffer()));

  return { url: `/generated-food-images/${filename}`, source: 'BytePlus Seedream', model, mimeType: contentType };
}


const PIXABAY_FOOD_KEYWORDS = [
  { test: /牛丼|ぎゅうどん|gyudon|beef rice bowl/i, keyword: "Japanese gyudon beef rice bowl food" },
  { test: /カツ丼|かつ丼|katsudon/i, keyword: "Japanese katsudon pork cutlet egg rice bowl food" },
  { test: /天丼|てんどん|tendon/i, keyword: "Japanese tendon tempura rice bowl food" },
  { test: /海鮮丼|かいせん丼|kaisendon/i, keyword: "Japanese kaisendon seafood rice bowl food" },
  { test: /中華丼|chukadon/i, keyword: "Japanese chukadon mixed vegetables meat rice bowl food" },
  { test: /麻婆豆腐|mabo tofu|mapo tofu/i, keyword: "Japanese mapo tofu rice meal food" },
  { test: /牛肉|beef/i, keyword: "Japanese beef rice bowl gyudon food" },
  { test: /納豆|natto/i, keyword: "Japanese natto fermented soybeans rice bowl food" },
  { test: /焼きそば|やきそば|yakisoba/i, keyword: "yakisoba Japanese stir fried noodles food" },
  { test: /照り焼き丼|てりやき丼|teriyaki don|teriyaki chicken rice bowl/i, keyword: "Japanese teriyaki chicken rice bowl food" },
  { test: /唐揚げ|からあげ|karaage/i, keyword: "Japanese karaage fried chicken food plate" },
  { test: /鮭|サーモン|salmon/i, keyword: "Japanese grilled salmon food plate" },
  { test: /豚.*生姜|生姜焼き|shogayaki|pork ginger/i, keyword: "Japanese pork ginger shogayaki food" },
  { test: /きつねうどん|kitsune udon/i, keyword: "kitsune udon Japanese noodle soup food" },
  { test: /うどん|udon/i, keyword: "Japanese udon noodle soup food" },
  { test: /親子丼|oyakodon/i, keyword: "Japanese oyakodon chicken egg rice bowl food" },
  { test: /とんかつ|tonkatsu/i, keyword: "Japanese tonkatsu pork cutlet food" },
  { test: /すき焼き|sukiyaki/i, keyword: "Japanese sukiyaki beef hot pot food" },
  { test: /ラーメン|ramen/i, keyword: "Japanese ramen noodle soup food" },
  { test: /寿司|すし|sushi/i, keyword: "Japanese sushi assorted sushi food" },
  { test: /カレー|curry/i, keyword: "Japanese curry rice food plate" },
  { test: /天ぷら|tempura/i, keyword: "Japanese tempura shrimp vegetables food" },
  { test: /焼き鳥|yakitori/i, keyword: "Japanese yakitori grilled chicken skewers food" },
  { test: /おにぎり|onigiri/i, keyword: "Japanese onigiri rice balls food" },
  { test: /味噌汁|みそ汁|miso soup/i, keyword: "Japanese miso soup bowl food" },
  { test: /餃子|gyoza/i, keyword: "Japanese gyoza dumplings food" },
  { test: /オムライス|omurice/i, keyword: "Japanese omurice omelette rice food" },
  { test: /焼き魚|grilled fish/i, keyword: "Japanese grilled fish set meal food" },
  { test: /卵焼き|目玉焼き|たまご|egg/i, keyword: "Japanese egg breakfast food plate" },
  { test: /鶏|チキン|chicken/i, keyword: "Japanese chicken rice bowl food" }
];

function getPixabayEnglishKeywords(input = {}) {
  const { name = "", nameJa = "" } = input && typeof input === "object" ? input : {};
  const sourceName = `${nameJa || ""} ${name || ""}`.trim();
  const mapped = PIXABAY_FOOD_KEYWORDS.find(item => item.test.test(sourceName))?.keyword;
  // Prefer the explicit Japanese-dish mapping. A generated free-form keyword can
  // describe a cook, restaurant, or preparation scene instead of the finished dish.
  const candidates = mapped
    ? [mapped]
    : (/[a-z]/i.test(name) ? [`${name} Japanese food dish`] : []);
  return [...new Set(candidates.map(value => value.replace(/\s+/g, " ").trim()))]
    .map(value => Array.from(value).slice(0, 100).join(""));
}

async function searchPixabayFoodImage(input = {}) {
  input = input && typeof input === "object" ? input : {};
  const apiKey = String(process.env.PIXABAY_API_KEY || "").trim();
  if (!apiKey) return null;

  const queries = getPixabayEnglishKeywords(input);
  if (!queries.length) {
    console.warn(`No trusted dish-specific Pixabay keyword mapping for "${input.nameJa || input.name || "unknown food"}".`);
    return null;
  }

  const stopWords = new Set(["food", "dish", "set", "meal", "japanese", "style", "fresh", "delicious", "recipe", "with", "and", "the"]);
  const rejectTags = /\b(chef|cook|cooking|kitchen|restaurant|waiter|waitress|people|person|man|woman|portrait|street|shop|store|market|vendor|customer|interior|exterior)\b/i;
  for (const queryText of queries.slice(0, 2)) {
    const url = new URL("https://pixabay.com/api/");
    url.search = new URLSearchParams({
      key: apiKey, q: queryText, image_type: "photo",
      orientation: "horizontal", category: "food", safesearch: "true",
      per_page: "50", order: "popular"
    });

    const response = await fetchJson(url, {}, 15000);
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.warn(`Pixabay search failed for "${queryText}": HTTP ${response.status} ${detail.slice(0, 120)}`);
      continue;
    }

    const data = await response.json();
    const hits = Array.isArray(data.hits) ? data.hits : [];
    if (!hits.length) continue;

    const tokens = [...new Set(queryText.toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ").split(/\s+/)
      .map(token => token.trim()).filter(token => token.length >= 4 && !stopWords.has(token)))];
    const ranked = hits.map(hit => {
      const tags = String(hit.tags || "");
      const searchable = `${tags} ${hit.pageURL || ""}`.toLowerCase();
      const matches = tokens.filter(token => searchable.includes(token));
      const rejected = rejectTags.test(tags);
      return { hit, score: matches.length, matches, rejected };
    }).filter(item => !item.rejected && item.score >= 1)
      .sort((a, b) => b.score - a.score);

    // Never accept an unrelated top result. If Pixabay cannot verify a dish tag,
    // return null so the app uses its bundled fallback image instead.
    const best = ranked[0];
    if (!best?.hit) continue;

    const hit = best.hit;
    const imageUrl = hit.largeImageURL || hit.webformatURL;
    if (!imageUrl) continue;
    return {
      url: imageUrl, source: "Pixabay",
      sourceUrl: hit.pageURL || "https://pixabay.com/",
      author: cleanText(hit.user || "Pixabay contributor", 100),
      tags: cleanText(hit.tags || "", 200),
      imageId: hit.id || null, searchKeyword: queryText,
      matchedTags: best.matches
    };
  }

  console.warn(`Pixabay returned no verified dish photo for: ${queries.join(" | ")}`);
  return null;
}

async function generateFoodImage(input = {}) {
  const cacheKey = normalizeDishName(input.nameJa || input.name || "");
  if (!foodImageMemoryCache.size) await readFoodImageCache();
  if (cacheKey && foodImageMemoryCache.has(cacheKey)) return foodImageMemoryCache.get(cacheKey);

  const queries = foodImageQueries(input);
  console.info(`Searching food image sources for "${input.nameJa || input.name || "food"}": ${queries.join(" | ")}`);

  // Free, keyless image sources first. Each provider is isolated so one outage
  // never prevents the next provider from being tried.
  const providers = [
    { name: "Wikimedia Commons", run: () => searchWikimediaFoodImage(queries) },
    { name: "Openverse", run: () => searchOpenverseFoodImage(queries) },
    { name: "TheMealDB", run: async () => {
      const meal = await searchTheMealDb(input.nameJa || input.name || "");
      return meal?.image ? {
        url: meal.image, sourceUrl: meal.source, title: meal.title,
        author: "TheMealDB", license: "See TheMealDB source", source: "TheMealDB"
      } : null;
    } }
  ];

  for (const provider of providers) {
    try {
      const result = await provider.run();
      if (result?.url) {
        console.info(`Food image found via ${provider.name}: ${result.title || input.nameJa || input.name}`);
        if (cacheKey) await saveFoodImageCache(cacheKey, result);
        return result;
      }
    } catch (error) {
      console.warn(`${provider.name} image search failed:`, cleanText(error.message || error, 220));
    }
  }

  // Pixabay remains an optional last-resort provider if the user already has
  // a key configured; no new key is required for the sources above.
  if (String(process.env.PIXABAY_API_KEY || "").trim()) {
    try {
      const result = await searchPixabayFoodImage(input);
      if (result?.url) {
        if (cacheKey) await saveFoodImageCache(cacheKey, result);
        return result;
      }
    } catch (error) {
      console.warn("Pixabay image search failed:", cleanText(error.message || error, 220));
    }
  }

  // Do not call Gemini image generation: quota exhaustion cannot be fixed by retries.
  console.warn(`No verified online image found for "${input.nameJa || input.name || "food"}"; app will use its existing placeholder.`);
  return null;
}

async function generateGeminiFoodImage({ name, nameJa, description, ingredients = [] }) {
  const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured for image generation");

  const model = String(process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image").trim();
  const prompt = [
    "Generate one photorealistic, appetizing food photograph for a Japanese food recommendation app.",
    `Dish name: ${name || ""}.`,
    `Japanese name: ${nameJa || ""}.`,
    `Description: ${description || ""}.`,
    `Main ingredients: ${ingredients.slice(0, 8).join(", ")}.`,
    "Show only the finished dish, beautifully plated, natural restaurant lighting, realistic food texture, close-up three-quarter view.",
    "No people, no hands, no text, no labels, no watermark, no collage, no borders.",
    "Landscape 4:3 composition suitable for a food card."
  ].join("\n");

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetchJson(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        responseModalities: ["TEXT", "IMAGE"],
        imageConfig: { aspectRatio: "4:3" }
      }
    })
  }, 90000);

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Gemini image API HTTP ${response.status}: ${detail.slice(0, 300)}`);
  }

  const data = await response.json();
  const parts = data.candidates?.[0]?.content?.parts || [];
  const imagePart = parts.find(part => part.inlineData?.data && /^image\//i.test(part.inlineData.mimeType || ""));
  if (!imagePart) {
    const reason = data.promptFeedback?.blockReason || data.candidates?.[0]?.finishReason || "No image data returned";
    throw new Error(`Gemini image generation returned no image (${reason})`);
  }

  const mimeType = imagePart.inlineData.mimeType || "image/png";
  const extension = mimeType.toLowerCase().includes("jpeg") ? "jpg"
    : mimeType.toLowerCase().includes("webp") ? "webp" : "png";
  const imageDir = path.join(__dirname, "public", "generated-food-images");
  await fs.mkdir(imageDir, { recursive: true });

  const safeName = Buffer.from(`${name || "food"}-${Date.now()}`).toString("hex").slice(0, 36);
  const filename = `${safeName}.${extension}`;
  const imagePath = path.join(imageDir, filename);
  await fs.writeFile(imagePath, Buffer.from(imagePart.inlineData.data, "base64"));

  return {
    url: `/generated-food-images/${filename}`,
    source: "Gemini AI",
    model,
    mimeType
  };
}

async function generateFoodIdea(context) {
  // Groq is primary; Gemini is an optional secondary provider.
  const recent = [...new Set([
    ...recentDishNames(context.meal, 15),
    ...(context.excludeNames || []).map(value => cleanText(value, 100)).filter(Boolean)
  ])];
  const recentKeys = new Set(recent.map(normalizeDishName));
  const failures = [];
  const providers = [
    { name: "groq", run: generateWithGroq, configured: Boolean(String(process.env.GROQ_API_KEY || "").trim()) },
    { name: "gemini", run: generateWithGemini, configured: Boolean(String(process.env.GEMINI_API_KEY || "").trim()) }
  ].filter(provider => provider.configured);

  if (!providers.length) throw new Error("GROQ_API_KEY is not configured. Add it to .env to enable AI recommendations.");

  for (const provider of providers) {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const prompt = aiPromptForFood({ ...context, excludeNames: recent }) +
        (attempt > 1 ? `\\nRETRY ${attempt}: Choose a different dish. Forbidden dishes: ${recent.join("、") || "なし"}.` : "");
      try {
        const result = await provider.run(prompt);
        const generated = validateGeneratedFood(result.generated);
        const candidate = normalizeDishName(generated.nameJa || generated.name || "");
        if (candidate && !recentKeys.has(candidate)) return { ...result, generated };
      } catch (error) {
        failures.push(`${provider.name}: ${error.message}`);
        if (/HTTP (?:400|401|403|404|429)/i.test(error.message)) break;
      }
    }
  }
  throw new Error(`AI recommendation providers failed: ${failures.join(" | ") || "repeated recent dishes"}`);
}

async function discoverDailyFood(context) {
  const { date, meal, weather } = context;
  const { generated, provider, model } = await generateFoodIdea(context);
  const rawIngredients = Array.isArray(generated.ingredients) ? generated.ingredients : [];
  const ingredients = rawIngredients.map(item => typeof item === "string"
    ? { name: cleanText(item, 120), amount: "" }
    : { name: cleanText(item?.name || "", 120), amount: cleanText(item?.amount || "", 100) }
  ).filter(item => item.name).slice(0, 30);
  const steps = (Array.isArray(generated.steps) ? generated.steps : [])
    .map(step => cleanText(step, 600)).filter(Boolean).slice(0, 16);
  const numericOrNull = value =>
    value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value))
      ? Number(value) : null;

  const name = cleanText(generated.name || generated.nameJa || "Today's Japanese dish", 140);
  let geminiImage = null;
  let imageGenerationError = null;
  try {
    geminiImage = await generateFoodImage({
      name,
      nameJa: generated.nameJa,
      description: generated.description,
      ingredients: ingredients.map(item => typeof item === "string" ? item : item?.name).filter(Boolean)
    });
  } catch (error) {
    const providerError = error.message || "Image generation failed";
    imageGenerationError = /429|RESOURCE_EXHAUSTED/i.test(providerError) && /quota|limit:\s*0|free.?tier/i.test(providerError)
      ? "Gemini image generation is unavailable: this API key has 0 image requests on its current free-tier quota. Enable image-generation billing/quota in Google AI Studio, or configure a different image provider/API key."
      : cleanText(providerError, 500);
    console.error("Food image generation failed:", providerError);
  }

  const id = `discovered-${date.replaceAll("-", "")}-${Buffer.from(name).toString("hex").slice(0, 12)}`;
  const food = {
    id, name, nameJa: cleanText(generated.nameJa || "", 100),
    description: cleanText(generated.description || "AIが提案した料理です。", 500),
    mealTypes: [meal], weather: [weather],
    minutes: numericOrNull(generated.minutes),
    calories: numericOrNull(generated.calories),
    budget: numericOrNull(generated.budget),
    difficulty: cleanText(generated.difficulty || "確認してください", 40),
    image: geminiImage?.url || "", imageMetadata: geminiImage, imageGenerationError,
    emoji: "🍽️", ingredients, steps,
    reason: cleanText(generated.recommendationReason || generated.description || "今日の天気と食事時間に合わせた料理です。", 300),
    recommendationReason: cleanText(generated.recommendationReason || generated.description || "今日の天気と食事時間に合わせた料理です。", 300),
    recommendationSource: provider, aiProvider: provider, aiModel: model,
    discoverySources: [],
    recipeProvider: `${provider} AI (generated recipe; not externally verified)`,
    recipeVerified: false,
    recipeNote: "Recipe and nutrition are AI-generated estimates. Please verify ingredient quantities and cooking safety.",
    discoveredAt: new Date().toISOString()
  };
  await saveDiscoveredFood(food);
  return { food, image: geminiImage, recipeSources: [], webImageCount: 0, aiProvider: provider, aiModel: model };
}

// Real user accounts: SQLite storage, scrypt password hashes, and server-side sessions.
app.get("/api/auth/me", (req, res) => res.json({ user: publicUser(currentUser(req)) }));

app.post("/api/auth/register", (req, res) => {
  const name = String(req.body?.name || "").trim().slice(0, 60);
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (name.length < 2) return res.status(400).json({ error: "名前は2文字以上で入力してください。" });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ error: "有効なメールアドレスを入力してください。" });
  if (password.length < 8 || password.length > 128) return res.status(400).json({ error: "パスワードは8〜128文字で入力してください。" });
  const salt = randomBytes(16).toString("hex");
  const passwordHash = hashPassword(password, salt);
  try {
    const result = authDb.prepare("INSERT INTO users (name, email, password_hash, password_salt) VALUES (?, ?, ?, ?)").run(name, email, passwordHash, salt);
    const token = randomBytes(32).toString("base64url");
    authDb.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(hashToken(token), Number(result.lastInsertRowid), Date.now() + SESSION_TTL_MS);
    setSessionCookie(res, token);
    return res.status(201).json({ user: publicUser(authDb.prepare("SELECT id, name, email, avatar_url AS avatarUrl, created_at AS createdAt FROM users WHERE id = ?").get(Number(result.lastInsertRowid))) });
  } catch (error) {
    if (String(error.message).includes("UNIQUE")) return res.status(409).json({ error: "このメールアドレスは既に登録されています。" });
    console.error("Registration failed:", error.message);
    return res.status(500).json({ error: "アカウントを作成できませんでした。" });
  }
});

app.post("/api/auth/login", (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const ip = req.ip || "unknown";
  const now = Date.now();
  const attempts = loginAttempts.get(ip) || { count: 0, resetAt: now + 15 * 60 * 1000 };
  if (attempts.resetAt < now) { attempts.count = 0; attempts.resetAt = now + 15 * 60 * 1000; }
  if (attempts.count >= 10) return res.status(429).json({ error: "ログイン試行が多すぎます。15分後に再試行してください。" });
  const user = authDb.prepare("SELECT id, name, email, password_hash, password_salt, avatar_url AS avatarUrl, created_at AS createdAt FROM users WHERE email = ?").get(email);
  const candidate = user ? hashPassword(password, user.password_salt) : hashPassword(password || "invalid-password", "rakushoku-invalid-salt");
  const valid = Boolean(user && timingSafeEqual(Buffer.from(candidate, "hex"), Buffer.from(user.password_hash, "hex")));
  if (!valid) {
    attempts.count += 1; loginAttempts.set(ip, attempts);
    return res.status(401).json({ error: "メールアドレスまたはパスワードが正しくありません。" });
  }
  loginAttempts.delete(ip);
  const token = randomBytes(32).toString("base64url");
  authDb.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(hashToken(token), user.id, now + SESSION_TTL_MS);
  setSessionCookie(res, token);
  return res.json({ user: publicUser(user) });
});

app.post("/api/auth/logout", (req, res) => {
  const token = requestCookie(req, SESSION_COOKIE);
  if (token) authDb.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.patch("/api/auth/profile", (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: "ログインしてください。" });
  const name = String(req.body?.name || "").trim().slice(0, 60);
  if (name.length < 2) return res.status(400).json({ error: "名前は2文字以上で入力してください。" });
  authDb.prepare("UPDATE users SET name = ? WHERE id = ?").run(name, user.id);
  res.json({ user: publicUser(authDb.prepare("SELECT id, name, email, avatar_url AS avatarUrl, created_at AS createdAt FROM users WHERE id = ?").get(user.id)) });
});

app.post("/api/auth/avatar", async (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: "ログインしてください。" });
  const dataUrl = String(req.body?.dataUrl || "");
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return res.status(400).json({ error: "JPG、PNG、WebP画像を選択してください。" });
  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length || buffer.length > 2 * 1024 * 1024) return res.status(413).json({ error: "プロフィール画像は2MB以下にしてください。" });
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[match[1]];
  const filename = `profile-${user.id}-${randomBytes(10).toString("hex")}.${ext}`;
  const avatarUrl = `/uploads/${filename}`;
  try {
    await fs.writeFile(path.join(UPLOAD_DIR, filename), buffer, { flag: "wx" });
    const previous = authDb.prepare("SELECT avatar_url AS avatarUrl FROM users WHERE id = ?").get(user.id)?.avatarUrl;
    authDb.prepare("UPDATE users SET avatar_url = ? WHERE id = ?").run(avatarUrl, user.id);
    if (previous && previous.startsWith("/uploads/")) {
      fs.unlink(path.join(UPLOAD_DIR, path.basename(previous))).catch(() => {});
    }
    const updated = authDb.prepare("SELECT id, name, email, avatar_url AS avatarUrl, created_at AS createdAt FROM users WHERE id = ?").get(user.id);
    return res.json({ user: publicUser(updated) });
  } catch (error) {
    console.error("Profile photo save failed:", error.message);
    return res.status(500).json({ error: "プロフィール画像を保存できませんでした。" });
  }
});

app.patch("/api/auth/password", (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: "ログインしてください。" });
  const oldPassword = String(req.body?.currentPassword || "");
  const newPassword = String(req.body?.newPassword || "");
  const record = authDb.prepare("SELECT password_hash, password_salt FROM users WHERE id = ?").get(user.id);
  const oldHash = hashPassword(oldPassword, record.password_salt);
  if (!timingSafeEqual(Buffer.from(oldHash, "hex"), Buffer.from(record.password_hash, "hex"))) return res.status(401).json({ error: "現在のパスワードが正しくありません。" });
  if (newPassword.length < 8 || newPassword.length > 128) return res.status(400).json({ error: "新しいパスワードは8〜128文字で入力してください。" });
  const salt = randomBytes(16).toString("hex");
  authDb.prepare("UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?").run(hashPassword(newPassword, salt), salt, user.id);
  authDb.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
  clearSessionCookie(res);
  return res.json({ ok: true, message: "パスワードを変更しました。もう一度ログインしてください。" });
});

// Favorites are private to the signed-in user.
function requireAccount(req, res) {
  const user = currentUser(req);
  if (!user) { res.status(401).json({ error: "ログインしてください。" }); return null; }
  return user;
}
app.get("/api/account/favorites", (req, res) => {
  const user = requireAccount(req, res); if (!user) return;
  const foods = authDb.prepare("SELECT id, food_key AS foodKey, name_ja AS nameJa, image_url AS imageUrl, created_at AS createdAt FROM favorite_foods WHERE user_id = ? ORDER BY created_at DESC").all(user.id);
  const places = authDb.prepare("SELECT id, place_id AS placeId, name, address, google_maps_uri AS googleMapsUri, created_at AS createdAt FROM favorite_places WHERE user_id = ? ORDER BY created_at DESC").all(user.id);
  res.json({ foods, places });
});
app.post("/api/account/favorites/foods", (req, res) => {
  const user = requireAccount(req, res); if (!user) return;
  const foodKey = String(req.body?.foodKey || "").trim().slice(0, 160);
  const nameJa = String(req.body?.nameJa || "").trim().slice(0, 120);
  const imageUrl = String(req.body?.imageUrl || "").trim().slice(0, 1000);
  if (!foodKey || !nameJa) return res.status(400).json({ error: "料理名が必要です。" });
  authDb.prepare("INSERT OR IGNORE INTO favorite_foods (user_id, food_key, name_ja, image_url) VALUES (?, ?, ?, ?)").run(user.id, foodKey, nameJa, imageUrl || null);
  res.status(201).json({ ok: true });
});
app.delete("/api/account/favorites/foods/:id", (req, res) => {
  const user = requireAccount(req, res); if (!user) return;
  authDb.prepare("DELETE FROM favorite_foods WHERE id = ? AND user_id = ?").run(Number(req.params.id), user.id);
  res.json({ ok: true });
});
app.post("/api/account/favorites/places", (req, res) => {
  const user = requireAccount(req, res); if (!user) return;
  const placeId = String(req.body?.placeId || "").trim().slice(0, 300);
  const name = String(req.body?.name || "").trim().slice(0, 180);
  const address = String(req.body?.address || "").trim().slice(0, 500);
  const googleMapsUri = String(req.body?.googleMapsUri || "").trim().slice(0, 1000);
  if (!placeId || !name) return res.status(400).json({ error: "店舗情報が不足しています。" });
  authDb.prepare("INSERT OR IGNORE INTO favorite_places (user_id, place_id, name, address, google_maps_uri) VALUES (?, ?, ?, ?, ?)").run(user.id, placeId, name, address || null, googleMapsUri || null);
  res.status(201).json({ ok: true });
});
app.delete("/api/account/favorites/places/:id", (req, res) => {
  const user = requireAccount(req, res); if (!user) return;
  authDb.prepare("DELETE FROM favorite_places WHERE id = ? AND user_id = ?").run(Number(req.params.id), user.id);
  res.json({ ok: true });
});

app.get("/api/places/search", async (req, res) => {
  const key = String(process.env.GOOGLE_MAPS_API_KEY || "").trim();
  if (!key) return res.status(503).json({ error: "GOOGLE_MAPS_API_KEY を .env に設定してください。" });
  const query = String(req.query.q || "").trim().slice(0, 180);
  if (!query) return res.status(400).json({ error: "検索する店舗名を入力してください。" });
  try {
    const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.googleMapsUri" },
      body: JSON.stringify({ textQuery: query, languageCode: "ja", regionCode: "JP", maxResultCount: 8 })
    });
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: data.error?.message || "Google Places 検索に失敗しました。" });
    const places = (data.places || []).map(place => ({
      placeId: place.id,
      name: place.displayName?.text || "名称不明",
      address: place.formattedAddress || "",
      googleMapsUri: place.googleMapsUri || ""
    }));
    res.json({ places });
  } catch (error) {
    console.error("Google Places search failed:", error.message);
    res.status(502).json({ error: "Google Places に接続できませんでした。" });
  }
});

app.get("/api/foods", (_req, res) => {

  const combined = [...discoveredFoods, ...foodCatalog];

  res.json({ foods: combined.map(({ ingredients, steps, ...food }) => food), count: combined.length });

});

app.get("/api/foods/:id", (req, res) => {

  const food = getFoodById(req.params.id);

  if (!food) return res.status(404).json({ error: "料理が見つかりません。" });

  res.json(food);

});

app.post("/api/food-assistant", async (req, res) => {
  const message = cleanText(req.body?.message || "", 500).trim();
  if (message.length < 2) return res.status(400).json({ error: "食べたいものや気分を入力してください。" });
  if (!String(process.env.GROQ_API_KEY || "").trim()) {
    return res.status(503).json({ error: "AI機能を使うには .env に GROQ_API_KEY を設定してください。" });
  }
  try {
    const model = String(process.env.GROQ_MODEL || "openai/gpt-oss-20b").trim();
    const response = await fetchJson("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model, temperature: 0.65, max_completion_tokens: 700,
        messages: [
          { role: "system", content: "You are Rakushoku's dedicated conversational food recommendation assistant, separate from the automatic daily menu. Reply in the same language as the user's latest message (Japanese or Burmese are supported). Be warm, concise, practical, and conversational. Understand preferences such as warm food, cold food, cheap meals, filling meals, vegetarian choices, cravings, weather, and budget. Recommend 1-3 realistic dishes available in Japan and explain briefly why they fit. Ask at most one short follow-up question only when essential. If useful, include a simple next step or recipe idea. Never claim restaurant availability, exact prices, allergy safety, or medical benefits as verified. Do not output JSON; reply as natural chat text." },
          { role: "user", content: `Current weather code: ${String(req.body?.weather ?? "unknown")}; temperature: ${Number.isFinite(Number(req.body?.temperature)) ? `${Number(req.body.temperature)}°C` : "unknown"}. User request: ${message}` }
        ]
      })
    }, 30000);
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`Groq API HTTP ${response.status}: ${detail.slice(0, 180)}`);
    }
    const data = await response.json();
    const reply = cleanText(data.choices?.[0]?.message?.content || "", 4000);
    if (!reply) throw new Error("AI returned an empty reply");
    return res.json({ reply, provider: "groq", model });
  } catch (error) {
    console.error("Food assistant failed:", error.message);
    return res.status(502).json({ error: "AIの返事を取得できませんでした。少し待ってからもう一度お試しください。" });
  }
});

app.get("/api/recommendation", async (req, res) => {

  const meal = ["breakfast", "lunch", "dinner"].includes(String(req.query.meal))

    ? String(req.query.meal) : mealForNow();

  const latitude = Number(req.query.latitude);

  const longitude = Number(req.query.longitude);

  let weather = ["clear", "cloudy", "rainy", "snowy"].includes(String(req.query.weather))

    ? String(req.query.weather) : "clear";

  let temperature = Number.isFinite(Number(req.query.temperature)) && req.query.temperature !== ""

    ? Number(req.query.temperature) : null;

  let weatherCode = req.query.weatherCode !== undefined && req.query.weatherCode !== ""

    ? Number(req.query.weatherCode) : null;

  // Automatically fetch current weather from Open-Meteo.

  if (validCoordinates(latitude, longitude)) {

    try {

      const url = new URL("https://api.open-meteo.com/v1/forecast");

      url.search = new URLSearchParams({

        latitude: String(latitude),

        longitude: String(longitude),

        current: "temperature_2m,apparent_temperature,weather_code",

        timezone: "auto"

      });

      const data = await fetchOpenMeteoJson(url, 10000);

      const current = data.current;

      if (current) {

        temperature = Number.isFinite(current.temperature_2m)

          ? current.temperature_2m : temperature;

        weatherCode = Number.isFinite(current.weather_code)

          ? current.weather_code : weatherCode;

        if (weatherCode !== null) {

          if ([0, 1].includes(weatherCode)) {

            weather = "clear";

          } else if ([2, 3, 45, 48].includes(weatherCode)) {

            weather = "cloudy";

          } else if (

            (weatherCode >= 51 && weatherCode <= 67) ||

            (weatherCode >= 80 && weatherCode <= 82) ||

            (weatherCode >= 95 && weatherCode <= 99)

          ) {

            weather = "rainy";

          } else if (

            (weatherCode >= 71 && weatherCode <= 77) ||

            (weatherCode >= 85 && weatherCode <= 86)

          ) {

            weather = "snowy";

          }

        }

      }

    } catch (error) {

      console.warn("Automatic weather lookup failed:", error.message);

    }

  }

  const budget = Math.max(100, Math.min(10000, Number(req.query.budget) || 10000));

  const preference = String(req.query.preference || "").slice(0, 100);
  const excludeIds = String(req.query.excludeIds || "").split(",").map(value => value.trim()).filter(Boolean).slice(0, 10);
  const excludeNames = String(req.query.excludeNames || "").split("|").map(value => value.trim()).filter(Boolean).slice(0, 10);
  const forceLocal = String(req.query.forceLocal || "") === "1";

  const locationKey = validCoordinates(latitude, longitude)

    ? `${latitude.toFixed(1)},${longitude.toFixed(1)}`

    : "default";

  const date = tokyoDateKey();

  const cacheKey = `fresh-food-history-v6:${date}:${locationKey}:${meal}:${weather}:${temperature ?? "na"}:${weatherCode ?? "na"}:${budget}:${preference.toLowerCase()}:${forceLocal ? "local" : "ai"} :${excludeIds.slice().sort().join(",")}:${excludeNames.slice().sort().join("|")}`;

  if (dailyRecommendationCache[cacheKey]) {
    const cached = dailyRecommendationCache[cacheKey];
    // Keep the daily dish and its selected photo stable. Previously only locally
    // generated image paths were accepted, so Pixabay URLs were discarded and
    // the same external searches ran repeatedly on every page refresh.
    if (cached?.recommendation?.id && cached?.recommendation?.image) {
      return res.json({ ...cached, cached: true, date });
    }
    delete dailyRecommendationCache[cacheKey];
  }

  if (recommendationInFlight.has(cacheKey)) {

    try { return res.json({ ...(await recommendationInFlight.get(cacheKey)), sharedRequest: true, date }); }

    catch { /* run fallback below */ }

  }

  const task = (async () => {

    let recommendation = localFoodRecommendation({
      meal, weather, budget, excludeIds,
      excludeNames: [...new Set([...excludeNames, ...recentDishNames(meal, meal === "breakfast" ? 1 : 2)])]
    });
    let source = "local-fallback";
    let discovery = null;
    if (!forceLocal) {
      try {
        discovery = await discoverDailyFood({ date, meal, weather, temperature, weatherCode, budget, preference, latitude, longitude, excludeIds, excludeNames });
        recommendation = discovery.food;
        source = "internet-ai";
      } catch (error) {
        console.warn("Internet AI food discovery unavailable; using local catalogue:", error.message);
      }
    }

    const weatherLabel = ({ clear: "晴れ", cloudy: "くもり", rainy: "雨", snowy: "雪" })[weather] || weather;

    const payload = {

      recommendation, source, meal, weather, weatherLabel, temperature,

      reason: recommendation.recommendationReason || recommendation.reason,

      image: discovery?.image || recommendation.imageMetadata || null,

      imageSearch: discovery ? { webResults: discovery.webImageCount, selectedSource: discovery.image?.source || "none" } : null,

      recipeSources: discovery?.recipeSources || recommendation.discoverySources || [],

      aiProvider: discovery?.aiProvider || recommendation.aiProvider || null,

      aiModel: discovery?.aiModel || recommendation.aiModel || null,

      discoveryMode: discovery ? `${discovery.aiProvider}-recipe-plus-pixabay-or-local-image` : "local-catalogue-fallback",

      createdAt: new Date().toISOString()

    };

    // Cache a successful Internet discovery for the full Japan-local day.

    // Keep fallback results uncached so users can retry after adding/fixing API keys.

    if (source === "internet-ai") {

      dailyRecommendationCache[cacheKey] = payload;

      await saveDailyRecommendationCache();

    }

    return { ...payload, date, cached: false };

  })();

  recommendationInFlight.set(cacheKey, task);

  try {

    const payload = await task;

    res.json(payload);

  } catch (error) {

    console.error("Daily recommendation failed:", error.message);

    res.status(502).json({ error: "今日のおすすめを取得できませんでした。少し待ってから再試行してください。", code: "DAILY_DISCOVERY_FAILED" });

  } finally { recommendationInFlight.delete(cacheKey); }

});

app.get("/api/ai/status", (_req, res) => {
  const groqConfigured = Boolean(String(process.env.GROQ_API_KEY || "").trim());
  const geminiConfigured = Boolean(String(process.env.GEMINI_API_KEY || "").trim());
  const pixabayConfigured = Boolean(String(process.env.PIXABAY_API_KEY || "").trim());
  res.json({
    configured: groqConfigured || geminiConfigured,
    primary: groqConfigured ? "groq" : (geminiConfigured ? "gemini-fallback" : "local-fallback"),
    groqConfigured,
    groqModel: String(process.env.GROQ_MODEL || "openai/gpt-oss-20b"),
    geminiConfigured,
    geminiModel: String(process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"),
    pixabayConfigured,
    imageProvider: pixabayConfigured ? "pixabay" : "local-fallback",
    note: "Groq is the primary AI recipe provider. Gemini is an optional fallback. Pixabay supplies food photos when configured; otherwise built-in local images are used. Open-Meteo supplies weather and OpenStreetMap supplies nearby places."
  });
});

app.get("/api/health", (_req, res) => res.json({

  ok: true, app: "Rakushoku Restaurant Finder + Internet AI Food Discovery", version: APP_VERSION,

  cacheEntries: Object.keys(diskCache).length,

  providersConfigured: overpassEndpoints.length,

  lastSuccessfulProvider,

  lastProviderSuccessAt

}));

app.get("/api/overpass/servers", (_req, res) => res.json({

  servers: overpassEndpoints.map((url, i) => ({

    priority: i + 1, host: new URL(url).host,

    authentication: url.includes("api.overpass.ch/v1/") ? "api-key-configured" : "public",

    state: (endpointCooldownUntil.get(url) || 0) > Date.now() ? "cooldown" : "available-to-try"

  })),

  strategy: "sequential-failover-with-cooldown-and-stale-cache",

  lastSuccessfulProvider,

  lastProviderSuccessAt,

  note: "Configured status is not a live health check. A provider is confirmed only after a real query succeeds."

}));

app.get("/api/geocode", async (req, res) => {

  const q = String(req.query.q || "").trim();

  if (q.length < 2 || q.length > 120) return res.status(400).json({ error: "場所を2文字以上で入力してください。" });

  const key = `geo:${q.toLowerCase()}`;

  const cached = cacheRead(key);

  if (cached.fresh) return res.json({ ...cached.fresh, cached: true });

  try {

    const url = new URL("https://nominatim.openstreetmap.org/search");

    url.search = new URLSearchParams({ q, format: "jsonv2", limit: "5", countrycodes: "jp" });

    await waitForProviderSlot("geo");

    const response = await fetchJson(url, { headers: { "Accept-Language": "ja" } }, 12000);

    if (!response.ok) throw new Error(`Geocoder HTTP ${response.status}`);

    const rows = await response.json();

    const result = { results: rows.map(row => ({

      name: row.display_name, latitude: Number(row.lat), longitude: Number(row.lon)

    })) };

    await cacheWriteValue(key, result);

    res.json(result);

  } catch {

    if (cached.stale) return res.json({ ...cached.stale, cached: true, stale: true });

    res.status(502).json({ error: "場所を検索できませんでした。少し待ってから再試行してください。" });

  }

});

app.get("/api/weather", async (req, res) => {

  const latitude = Number(req.query.latitude);

  const longitude = Number(req.query.longitude);

  if (!validCoordinates(latitude, longitude)) {

    return res.status(400).json({

      error: "現在地の座標が正しくありません。",

      code: "INVALID_COORDINATES"

    });

  }

  // Weather must never use the application's long-lived (24h) general cache.
  // Keep only a short 5-minute weather cache, and allow the UI to force refresh.
  const key = `weather:${latitude.toFixed(3)}:${longitude.toFixed(3)}`;
  const WEATHER_CACHE_TTL_MS = 5 * 60 * 1000;
  const cachedItem = diskCache[key];
  const cacheAge = cachedItem ? Date.now() - Number(cachedItem.savedAt || 0) : Infinity;
  const forceRefresh = req.query.refresh === "1";

  res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.set("Pragma", "no-cache");
  res.set("Expires", "0");

  if (!forceRefresh && cachedItem?.value && cacheAge >= 0 && cacheAge <= WEATHER_CACHE_TTL_MS) {
    return res.json({ ...cachedItem.value, cached: true, cacheAgeSeconds: Math.round(cacheAge / 1000) });
  }

  const url = new URL("https://api.open-meteo.com/v1/forecast");

  url.search = new URLSearchParams({

    latitude: String(latitude),

    longitude: String(longitude),

    current: "temperature_2m,apparent_temperature,weather_code",

    timezone: "Asia/Tokyo"

  });

  let result = null;

  let lastError = null;

  for (let attempt = 1; attempt <= 3; attempt += 1) {

    try {

      const data = await fetchOpenMeteoJson(url, 15000);

      if (!data.current) {

        throw new Error("Open-Meteo response is missing current weather data");

      }

      result = {

        temperature: data.current.temperature_2m ?? null,

        feelsLike: data.current.apparent_temperature ?? null,

        weatherCode: data.current.weather_code ?? null,

        time: data.current.time ?? null,
        fetchedAt: new Date().toISOString(),
        timezone: data.timezone ?? "Asia/Tokyo",
        coordinates: { latitude, longitude }

      };

      break;

    } catch (error) {

      lastError = error;

      console.warn(`[Weather] Attempt ${attempt}/3 failed:`, error.message);

      if (error.retryable === false || attempt === 3) break;

      await sleep(1000 * attempt);

    }

  }

  if (result) {

    try {

      await cacheWriteValue(key, result);

    } catch (error) {

      // A cache disk-write problem must not turn a successful weather response into an API error.

      console.warn("[Weather] Cache write failed:", error.message);

    }

    return res.json({ ...result, cached: false });

  }

  // Do not present old weather as current weather. If live lookup fails,
  // return an explicit unavailable response instead of stale temperature data.

  console.error("[Weather] All attempts failed:", lastError?.message || "Unknown error");

  return res.status(503).json({

    error: "天気情報を一時的に取得できません。",

    code: "WEATHER_UNAVAILABLE",

    fallback: true

  });

});

app.get("/api/restaurants", async (req, res) => {

  const latitude = Number(req.query.latitude), longitude = Number(req.query.longitude);

  const category = String(req.query.category || "all");

  const radius = Math.min(Math.max(Number(req.query.radius) || 2000, 500), 5000);

  if (!validCoordinates(latitude, longitude)) return res.status(400).json({ error: "現在地の座標が正しくありません。" });

  const customQuery = cleanText(req.query.query || "", 40).trim();
  if (category === "custom" && customQuery.length < 2) return res.status(400).json({ error: "料理名やジャンルを2文字以上入力してください。" });
  const customAliases = {
    "韓国料理": "korean|korea|韓国|焼肉|bibimbap|キムチ|korean barbecue",
    "中華料理": "chinese|china|中華|餃子|麻婆|chinese restaurant",
    "ベトナム料理": "vietnamese|vietnam|ベトナム|pho|フォー|バインミー",
    "タイ料理": "thai|thailand|タイ|pad thai|トムヤム",
    "インド料理": "indian|india|インド|カレー|ナン|biryani",
    "たこ焼き": "takoyaki|たこ焼き|たこやき",
    "うどん": "udon|うどん",
    "そば": "soba|そば|蕎麦",
    "寿司": "sushi|寿司|すし",
    "ラーメン": "ramen|ラーメン|らーめん",
    "焼き鳥": "yakitori|焼き鳥|やきとり",
    "ice": "ice cream|ice_cream|gelato|soft serve|アイス|アイスクリーム|ジェラート|ソフトクリーム",
    "ice cream": "ice cream|ice_cream|gelato|soft serve|アイス|アイスクリーム|ジェラート|ソフトクリーム",
    "アイス": "ice cream|ice_cream|gelato|soft serve|アイス|アイスクリーム|ジェラート|ソフトクリーム",
    "アイスクリーム": "ice cream|ice_cream|gelato|soft serve|アイス|アイスクリーム|ジェラート|ソフトクリーム",
    "ジェラート": "gelato|ice cream|ジェラート|アイスクリーム",
    "ソフトクリーム": "soft serve|ice cream|ソフトクリーム"
  };
  const customRawTerms = category === "custom" ? (customAliases[customQuery.toLowerCase()] || customAliases[customQuery] || customQuery).split("|") : [];
  const customTerms = customRawTerms.map(term => term.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).filter(Boolean).join("|");
  const customFilter = category === "custom"
    ? `(${['cuisine','cuisine:ja','name','name:ja','name:en','shop','amenity'].map(tag => `nwr["${tag}"~"${customTerms}",i](around:${radius},${latitude},${longitude});`).join("")})`
    : `nwr${categoryFilters[category] || categoryFilters.all}(around:${radius},${latitude},${longitude});`;
  const filter = categoryFilters[category] || categoryFilters.all;

  const key = `restaurants:${latitude.toFixed(3)}:${longitude.toFixed(3)}:${category}:${customQuery.toLowerCase()}:${radius}`;

  const cached = cacheRead(key);

  if (cached.fresh) return res.json({ ...cached.fresh, cached: true });

  if (inFlight.has(key)) {

    try { return res.json({ ...(await inFlight.get(key)), sharedRequest: true }); }

    catch { /* continue to stale-cache/error handling below */ }

  }

  const task = (async () => {

    const query = `[out:json][timeout:40];(${category === "custom" ? customFilter : `nwr${filter}(around:${radius},${latitude},${longitude});`});out center tags;`;

    const { elements, provider } = await queryOverpass(query);

    const seen = new Set();

    const restaurants = elements.map(place => {

      const tags = place.tags || {};

      const lat = Number(place.lat ?? place.center?.lat), lon = Number(place.lon ?? place.center?.lon);

      const name = String(tags.name || tags["name:ja"] || tags["name:en"] || "").trim();

      if (!name || !validCoordinates(lat, lon)) return null;
      if (category === "custom") {
        const searchable = [tags.name, tags["name:ja"], tags["name:en"], tags.cuisine, tags["cuisine:ja"], tags.shop, tags.amenity, tags.description]
          .filter(Boolean).join(" ").toLowerCase().replace(/[_-]+/g, " ");
        const relevant = customRawTerms.some(term => searchable.includes(term.toLowerCase().replace(/[_-]+/g, " ")));
        if (!relevant) return null;
      }

      const id = `${place.type}-${place.id}`;

      if (seen.has(id)) return null;

      seen.add(id);

      const distance = distanceKm(latitude, longitude, lat, lon);

      const address = [tags["addr:city"], tags["addr:suburb"], tags["addr:street"], tags["addr:housenumber"]].filter(Boolean).join(" ");

      const mapQuery = encodeURIComponent(`${name} ${lat},${lon}`);

      return {

        id, name, category: tags.cuisine || tags.amenity || "restaurant",

        address: address || "住所情報なし", latitude: lat, longitude: lon,

        distanceKm: Number(distance.toFixed(2)), cuisine: tags.cuisine || "",

        openingHours: tags.opening_hours || "", priceLevel: tags["price:range"] || "",

        imageUrl: /^https?:\/\//i.test(tags.image || "") ? tags.image : "",

        mapUrl: `https://www.google.com/maps/search/?api=1&query=${mapQuery}`,

        osmUrl: `https://www.openstreetmap.org/${place.type}/${place.id}`

      };

    }).filter(Boolean).sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 40);

    const result = { restaurants, count: restaurants.length, provider };

    await cacheWriteValue(key, result);

    return result;

  })();

  inFlight.set(key, task);

  try {

    const result = await task;

    res.json(result);

  } catch (error) {

    console.error("Restaurant search failed:", error.message);

    if (cached.stale) return res.json({ ...cached.stale, cached: true, stale: true });

    res.status(503).json({

      error: "お店の検索サーバーが一時的に利用できません。少し時間をおいて再検索してください。",

      code: "RESTAURANT_PROVIDER_UNAVAILABLE"

    });

  } finally { inFlight.delete(key); }

});

await loadCache();

await loadFoods();

await loadDiscoveredFoods();

app.listen(PORT, () => {

  console.log(`楽食 Restaurant Finder v${APP_VERSION} running: http\://localhost:${PORT}`);

  console.log(`Overpass providers configured: ${overpassEndpoints.length}`);

});
