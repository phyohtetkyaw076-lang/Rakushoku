const state = {
  latitude: null,
  longitude: null,
  locationName: "現在地",
  category: "all",
  customRestaurantQuery: "",
  restaurants: [],
  weatherCode: 0,
  temperature: null,
  foods: []
};

const $ = id => document.getElementById(id);
const statusEl = $("status");
const gridEl = $("restaurantGrid");

function showStatus(message, type = "") {
  statusEl.textContent = message;
  statusEl.className = `status ${type}`.trim();
  statusEl.hidden = false;
}
function showSearching(message = "近くのお店を探しています…") {
  statusEl.className = "status search-status is-searching";
  statusEl.innerHTML = `<div class="search-status-copy"><strong>${escapeHtml(message)}</strong><small>検索しています</small><span class="search-dots"><i></i><i></i><i></i></span></div>`;
  statusEl.hidden = false;
}
function hideStatus() {
  statusEl.hidden = true;
  statusEl.classList.remove("is-searching");
}

function weatherDescription(code) {
  if (code === 0) return ["☀️", "快晴"];
  if ([1, 2].includes(code)) return ["🌤️", "晴れ時々くもり"];
  if (code === 3) return ["☁️", "くもり"];
  if ([45, 48].includes(code)) return ["🌫️", "霧"];
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return ["🌧️", "雨"];
  if ([71, 73, 75, 85, 86].includes(code)) return ["❄️", "雪"];
  if ([95, 96, 99].includes(code)) return ["⛈️", "雷雨"];
  return ["🌤️", "天気情報"];
}

async function loadWeather(forceRefresh = false) {
  if (state.latitude == null) return;
  try {
    const params = new URLSearchParams({
      latitude: state.latitude,
      longitude: state.longitude,
      ...(forceRefresh ? { refresh: "1" } : {})
    });
    const response = await fetch(`/api/weather?${params}`, { cache: "no-store" });
    if (!response.ok) throw new Error("weather");
    const data = await response.json();
    state.weatherCode = data.weatherCode;
    state.temperature = data.temperature;
    const [icon, label] = weatherDescription(data.weatherCode);
    $("weatherCard").querySelector(".weather-icon").textContent = icon;
    $("weatherTitle").textContent = `${label} · ${data.temperature ?? "--"}°C`;
    const observedAt = data.time ? new Date(data.time).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tokyo" }) : "";
    $("weatherText").textContent = `体感温度 ${data.feelsLike ?? "--"}°C · ${state.locationName}${observedAt ? ` · ${observedAt}時点` : ""}`;
    if ($("heroWeatherLabel")) $("heroWeatherLabel").textContent = `${icon} ${data.temperature ?? "--"}°C`;
    if ($("heroWeatherDesc")) $("heroWeatherDesc").textContent = label;
    if (typeof loadRecommendation === "function") loadRecommendation();
    if (typeof loadHeroTodayRecommendations === "function") loadHeroTodayRecommendations();
  } catch {
    $("weatherTitle").textContent = "天気情報を取得できません";
    $("weatherText").textContent = "天気を取得できませんでした。天気以外の条件でおすすめを表示します。";
    if ($("heroWeatherLabel")) $("heroWeatherLabel").textContent = "Weather unavailable";
    if ($("heroWeatherDesc")) $("heroWeatherDesc").textContent = "天気情報を取得できません";
    // Still show a location-based food recommendation if weather service is temporarily unavailable.
    if (typeof loadRecommendation === "function") loadRecommendation();
    if (typeof loadHeroTodayRecommendations === "function") loadHeroTodayRecommendations();
  }
}

function setLocation(lat, lon, name) {
  state.latitude = Number(lat);
  state.longitude = Number(lon);
  state.locationName = name || "選択した場所";
  $("placeInput").value = state.locationName;
  $("placeResults").replaceChildren();
  loadWeather(true);
}

function useGPS() {
  if (!navigator.geolocation) {
    showStatus("このブラウザでは位置情報を利用できません。場所を入力して検索してください。", "error");
    $("weatherTitle").textContent = "位置情報を利用できません";
    $("weatherText").textContent = "場所を入力するか、対応ブラウザで開いてください。";
    return;
  }
  $("weatherTitle").textContent = "現在地の許可を確認しています…";
  $("weatherText").textContent = "ブラウザに表示される位置情報の許可で「許可」を選んでください。";
  showStatus("現在地を取得しています…");
  navigator.geolocation.getCurrentPosition(
    position => {
      setLocation(position.coords.latitude, position.coords.longitude, "現在地");
      showStatus("現在地を取得しました。今日のおすすめを自動で表示します。");
    },
    error => {
      const message = error.code === 1
        ? "位置情報が許可されていません。Safariのサイト設定で位置情報を許可して「現在地を更新」を押してください。"
        : "現在地を取得できませんでした。ネットワークと位置情報設定を確認するか、場所を入力してください。";
      $("weatherTitle").textContent = "位置情報を許可してください";
      $("weatherText").textContent = message;
      showStatus(message, "error");
    },
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
  );
}

async function searchPlace() {
  const q = $("placeInput").value.trim();
  if (q.length < 2) return showStatus("駅名や地域名を2文字以上で入力してください。", "error");
  $("placeSearch").disabled = true;
  $("placeResults").replaceChildren();
  showSearching("場所を検索しています…");
  try {
    const response = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "検索できませんでした");
    if (!data.results.length) return showStatus("場所が見つかりませんでした。別の地名で試してください。");
    data.results.forEach(place => {
      const button = document.createElement("button");
      button.className = "place-option";
      button.textContent = place.name;
      button.addEventListener("click", () => {
        setLocation(place.latitude, place.longitude, place.name);
        showStatus("場所を選択しました。「お店を探す」を押してください。");
      });
      $("placeResults").append(button);
    });
    showStatus("候補から場所を選んでください。");
  } catch (error) {
    showStatus(error.message, "error");
  } finally {
    $("placeSearch").disabled = false;
  }
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

// Use local, bundled food photos as reliable fallbacks when an external image is missing.
function foodImageFallback(food = {}) {
  const text = `${food.nameJa || ""} ${food.name || ""} ${food.id || ""}`.toLowerCase();
  if (/ラーメン|ramen|うどん|udon|そば|soba|麺/.test(text)) return "/images/food-ramen.jpg";
  if (/カレー|curry/.test(text)) return "/images/food-curry.jpg";
  if (/寿司|すし|sushi|刺身|sashimi/.test(text)) return "/images/food-sushi.jpg";
  if (/たこ焼き|takoyaki/.test(text)) return "/images/food-takoyaki.jpg";
  return "/images/food-feast-background.png";
}
function preferredFoodImage(food = {}) {
  return food.image || food.imageUrl || foodImageFallback(food);
}

function localRecommendation(place) {
  const weatherText = $("weatherTitle").textContent;
  if (weatherText.includes("雨")) return "雨の日は近くのお店がおすすめ";
  if (place.distanceKm <= 0.7) return "近くて行きやすいお店";
  if (place.cuisine) return `${place.cuisine} が楽しめるお店`;
  return "今日の候補におすすめ";
}

function renderRestaurants(restaurants) {
  gridEl.replaceChildren();
  $("resultCount").textContent = `${restaurants.length} 件`;
  if (!restaurants.length) {
    statusEl.className = "status search-status is-not-found";
    statusEl.innerHTML = `<div class="search-status-copy"><strong>お店が見つかりませんでした</strong><small>検索範囲を広げるか、別のカテゴリーを試してください。</small></div>`;
    statusEl.hidden = false;
    return;
  }
  hideStatus();
  restaurants.forEach(place => {
    const card = document.createElement("article");
    card.className = "restaurant-card";
    const name = escapeHtml(place.name);
    const cuisine = escapeHtml(place.cuisine || place.category);
    const address = escapeHtml(place.address);
    const hours = place.openingHours ? `<span class="tag">営業時間: ${escapeHtml(place.openingHours)}</span>` : "";
    card.innerHTML = `
      <div class="restaurant-tags"><span class="tag">${cuisine}</span><span class="tag">${place.distanceKm} km</span></div>
      <h3>${name}</h3>
      <div class="restaurant-meta">${address}</div>
      <div class="restaurant-meta">${escapeHtml(localRecommendation(place))}</div>
      <div class="restaurant-tags">${hours}</div>
      <div class="card-actions">
        <a class="map-link" href="${place.mapUrl}" target="_blank" rel="noopener">Google Mapsで見る ↗</a>
        <a class="osm-link" href="${place.osmUrl}" target="_blank" rel="noopener">情報元</a>
      </div>`;
    gridEl.append(card);
  });
  // Store-photo lookup is intentionally disabled; restaurant cards use text and map links only.
  // Hide runner after search results have rendered.
  hideStatus();
}


async function searchRestaurants() {
  if (state.latitude == null || state.longitude == null) {
    showStatus("先に現在地を取得するか、場所を入力して選択してください。", "error");
    return;
  }
  const button = $("searchButton");
  button.disabled = true;
  button.querySelector("span").textContent = "検索中…";
  gridEl.replaceChildren();
  showSearching("近くのお店を探しています…");
  const params = new URLSearchParams({
    latitude: state.latitude,
    longitude: state.longitude,
    category: state.customRestaurantQuery ? "custom" : state.category,
    ...(state.customRestaurantQuery ? { query: state.customRestaurantQuery } : {}),
    radius: $("radiusSelect").value
  });
  try {
    const response = await fetch(`/api/restaurants?${params}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "お店を検索できませんでした。");
    state.restaurants = data.restaurants || [];
    renderRestaurants(state.restaurants);
    if (data.cached && state.restaurants.length) {
      $("resultCount").textContent += " · 保存データ";
    }
  } catch (error) {
    showStatus(`${error.message} ネットワークを確認して、少し待ってから再検索してください。`, "error");
    $("resultCount").textContent = "検索できませんでした";
  } finally {
    button.disabled = false;
    button.querySelector("span").textContent = "お店を探す";
  }
}

$("gpsButton").addEventListener("click", useGPS);
$("refreshLocation").addEventListener("click", useGPS);
$("placeSearch").addEventListener("click", searchPlace);
$("placeInput").addEventListener("keydown", event => {
  if (event.key === "Enter") searchPlace();
});
$("searchButton").addEventListener("click", searchRestaurants);
$("categoryChips").addEventListener("click", event => {
  const chip = event.target.closest("[data-category]");
  if (!chip) return;
  document.querySelectorAll(".chip").forEach(item => item.classList.toggle("active", item === chip));
  state.category = chip.dataset.category;
  state.customRestaurantQuery = "";
  const customInput = $("restaurantKeyword"); if (customInput) customInput.value = "";
});

$("customRestaurantSearch")?.addEventListener("click", () => {
  const query = $("restaurantKeyword").value.trim();
  if (query.length < 2) return showStatus("料理名やジャンルを2文字以上入力してください。", "error");
  state.customRestaurantQuery = query;
  document.querySelectorAll(".chip").forEach(item => item.classList.remove("active"));
  searchRestaurants();
});
$("restaurantKeyword")?.addEventListener("keydown", event => {
  if (event.key === "Enter") { event.preventDefault(); $("customRestaurantSearch").click(); }
});

fetch("/api/health").then(r => r.json()).then(data => {
  if (data.ok) console.log(`楽食 ${data.version} ready`);
});



let heroRecommendations = [];
let heroRecommendationIndex = 0;
let heroRotationTimer = null;

function renderHeroRecommendation(index = 0) {
  if (!heroRecommendations.length) return;
  heroRecommendationIndex = (index + heroRecommendations.length) % heroRecommendations.length;
  const item = heroRecommendations[heroRecommendationIndex];
  const food = item.food;
  // Never use ramen/sushi as a generic fallback for a different dish.
  // A neutral placeholder is safer than a misleading food photo.
  const image = preferredFoodImage(food);
  const back = heroRecommendations[(heroRecommendationIndex + 1) % heroRecommendations.length]?.food;
  const heroImage = $("heroFoodImage");
  heroImage.onerror = () => { heroImage.onerror = null; heroImage.src = foodImageFallback(food); };
  heroImage.src = image;
  $("heroFoodImage").alt = food.name || "Today's recommendation";
  $("heroFoodName").textContent = food.name || food.nameJa || "Today's recommendation";
  $("heroFoodDescription").textContent = food.recommendationReason || food.description || "今日の条件に合わせたおすすめ料理です。";
  $("heroSlideCount").textContent = `${String(heroRecommendationIndex + 1).padStart(2, "0")} / ${String(heroRecommendations.length).padStart(2, "0")}`;
  $("heroSlideDate").textContent = `${item.meal.label} · 今日のおすすめ`;
  const backImage = $("heroBackImage");
  backImage.onerror = () => { backImage.onerror = null; backImage.src = foodImageFallback(back || food); };
  backImage.src = preferredFoodImage(back || food);
}
function setHeroRecommendations(items) {
  heroRecommendations = items.filter(item => item.food);
  if (!heroRecommendations.length) return;
  renderHeroRecommendation(0);
  if (heroRotationTimer) clearInterval(heroRotationTimer);
  heroRotationTimer = setInterval(() => renderHeroRecommendation(heroRecommendationIndex + 1), 6500);
}

async function loadHeroTodayRecommendations() {
  if (state.latitude == null || state.longitude == null) return;
  const meals = [
    { key: "breakfast", label: "朝ごはん" },
    { key: "lunch", label: "昼ごはん" },
    { key: "dinner", label: "晩ごはん" }
  ];
  try {
    const items = await Promise.all(meals.map(async meal => {
      const params = new URLSearchParams({
        budget: "10000",
        preference: "",
        weather: weatherGroupForRecommendation(),
        temperature: state.temperature == null ? "" : String(state.temperature),
        weatherCode: state.weatherCode == null ? "" : String(state.weatherCode),
        latitude: String(state.latitude),
        longitude: String(state.longitude),
        meal: meal.key
      });
      const response = await fetch(`/api/recommendation?${params}`);
      const data = await response.json();
      if (!response.ok || !data.recommendation) {
        throw new Error(data.error || `${meal.label}のおすすめを取得できませんでした。`);
      }
      return { meal, food: data.recommendation };
    }));
    setHeroRecommendations(items);
  } catch (error) {
    console.warn("Today's three hero recommendations could not be loaded:", error.message);
  }
}

$("heroPrev")?.addEventListener("click", () => renderHeroRecommendation(heroRecommendationIndex - 1));
$("heroNext")?.addEventListener("click", () => renderHeroRecommendation(heroRecommendationIndex + 1));


// Daily meal recommendations and recipe details
function currentMeal() {
  const hour = Number(new Intl.DateTimeFormat("en-US", {
    hour: "2-digit", hour12: false, timeZone: "Asia/Tokyo"
  }).format(new Date()));
  return hour >= 5 && hour < 10 ? "breakfast" : hour >= 10 && hour < 16 ? "lunch" : "dinner";
}
function weatherGroupForRecommendation() {
  const code = Number(state.weatherCode);
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "snowy";
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99].includes(code)) return "rainy";
  if ([2, 3, 45, 48].includes(code)) return "cloudy";
  return "clear";
}
function safeImage(image, emoji, name) {
  const fallbackImage = foodImageFallback({ name });
  const fallback = `<img class="food-photo" src="${fallbackImage}" alt="${escapeHtml(name)}" loading="lazy">`;
  const chosen = image || fallbackImage;
  return `<img class="food-photo" src="${escapeHtml(chosen)}" alt="${escapeHtml(name)}" loading="lazy" onerror="this.onerror=null;this.src='${fallbackImage}'">`;
}
function renderFoodCard(food, recommended = false) {
  const card = document.createElement("article");
  card.className = recommended ? "daily-food-card" : "food-library-card";
  const image = safeImage(food.image, food.emoji, food.name);
  const reason = food.recommendationReason || food.reason || food.description || "";
  card.innerHTML = `
    <div class="food-card-image">${image}${recommended ? '<span class="ai-ribbon">✦ AI PICK</span>' : ""}</div>
    <div class="food-card-body">
      <div class="food-card-kicker">${escapeHtml(food.nameJa || "")}</div>
      <h3>${escapeHtml(food.name)}</h3>
      <p>${escapeHtml(reason)}</p>
      <div class="food-facts">
        <span>◷ ${Number(food.minutes) > 0 ? Number(food.minutes) + " min" : "Time varies"}</span>
        <span>♨ ${Number(food.calories) > 0 ? Number(food.calories) + " kcal" : "Calories unavailable"}</span>
        <span>${Number(food.budget) > 0 ? "¥" + Number(food.budget) : "Price varies"}</span>
      </div>
      ${food.imageMetadata?.sourceUrl ? `<a class="image-credit" href="${escapeHtml(food.imageMetadata.sourceUrl)}" target="_blank" rel="noopener">Photo: ${escapeHtml(food.imageMetadata.source || "Image source")} · ${escapeHtml(food.imageMetadata.license || "view license")}</a>` : ""}
      <div class="food-card-actions">
        <button class="food-save-button" type="button" data-save-food data-food-key="${escapeHtml(food.id || food.nameJa || food.name)}" data-food-name="${escapeHtml(food.nameJa || food.name)}" data-food-image="${escapeHtml(food.image || "")}">♡ Save</button>
        <button class="food-detail-button" type="button" data-food-id="${escapeHtml(food.id)}">View recipe <span>→</span></button>
      </div>
    </div>`;
  return card;
}
function showRecommendationStatus(message, isError = false) {
  const el = $("recommendationStatus");
  el.textContent = message;
  el.classList.toggle("error", isError);
}
let recommendationLoadPromise = null;
let recommendationRefreshCount = 0;
let recommendationHistory = [];
let recommendationHistoryIndex = 0;

function rememberRecommendation(food) {
  if (!food) return false;
  const key = String(food.id || food.nameJa || food.name || "").trim().toLowerCase();
  if (!key) return false;
  if (recommendationHistory.some(item =>
    String(item.id || item.nameJa || item.name || "").trim().toLowerCase() === key
  )) return false;
  recommendationHistory.push(food);
  return true;
}

function renderRememberedRecommendation(food, meal) {
  const card = $("recommendationCard");
  card.replaceChildren();
  const section = document.createElement("section");
  section.className = `meal-recommendation meal-${meal.key}`;
  const heading = document.createElement("div");
  heading.className = "meal-card-heading";
  heading.innerHTML = `<span>${meal.emoji}</span><div><small>${meal.key.toUpperCase()}</small><h3>${meal.label}のおすすめ</h3></div>`;
  section.appendChild(heading);
  section.appendChild(renderFoodCard(food, true));
  card.appendChild(section);
  showRecommendationStatus(`${meal.label} · 前に表示したおすすめです。`);
}

async function loadRecommendation() {
  if (recommendationLoadPromise) return recommendationLoadPromise;
  recommendationLoadPromise = loadRecommendationOnce();
  try { return await recommendationLoadPromise; }
  finally { recommendationLoadPromise = null; }
}
async function loadRecommendationOnce() {
  const button = $("recommendButton");
  button.disabled = true;
  button.querySelector("span").textContent = "考えています…";
  if (state.latitude == null || state.longitude == null) {
    showRecommendationStatus("まず「現在地を更新」または場所を検索してください。現在の時間と天気に合わせて1品おすすめします。");
    button.disabled = false;
    button.querySelector("span").textContent = "今日のおすすめを見る";
    return;
  }

  const card = $("recommendationCard");
  card.replaceChildren();
  const mealKey = currentMeal();
  const meal = {
    breakfast: { key: "breakfast", label: "朝ごはん", emoji: "🌅" },
    lunch: { key: "lunch", label: "昼ごはん", emoji: "☀️" },
    dinner: { key: "dinner", label: "晩ごはん", emoji: "🌙" }
  }[mealKey];

  // Three new dishes are offered per page session. After that, cycle through
  // the three latest dishes without making further recommendation API calls.
  if (recommendationRefreshCount >= 3 && recommendationHistory.length) {
    const lastThree = recommendationHistory.slice(-3);
    const remembered = lastThree[recommendationHistoryIndex % lastThree.length];
    recommendationHistoryIndex += 1;
    renderRememberedRecommendation(remembered, meal);
    button.disabled = false;
    button.querySelector("span").textContent = "おすすめをもう一度選ぶ";
    return;
  }

  const dateLabel = new Intl.DateTimeFormat("ja-JP", { dateStyle: "full", timeZone: "Asia/Tokyo" }).format(new Date());
  if ($("dailyDate")) $("dailyDate").textContent = `${dateLabel} · ${meal.label}`;
  showRecommendationStatus(`${meal.emoji} 現在の時間と天気に合うおすすめを1品選んでいます…`);

  const params = new URLSearchParams({
    budget: "10000",
    preference: "",
    weather: weatherGroupForRecommendation(),
    temperature: state.temperature == null ? "" : String(state.temperature),
    weatherCode: state.weatherCode == null ? "" : String(state.weatherCode),
    latitude: String(state.latitude),
    longitude: String(state.longitude),
    meal: meal.key,
    excludeIds: recommendationHistory.map(item => item.id).filter(Boolean).join(","),
    excludeNames: recommendationHistory.map(item => item.nameJa || item.name).filter(Boolean).join("|")
  });

  try {
    const response = await fetch(`/api/recommendation?${params}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "おすすめを取得できませんでした。");
    const food = data.recommendation;
    if (!food) throw new Error("おすすめ料理データがありません。");

    const addedNewDish = rememberRecommendation(food);
    if (addedNewDish) {
      recommendationRefreshCount += 1;
    }

    const mealSection = document.createElement("section");
    mealSection.className = `meal-recommendation meal-${meal.key}`;
    const heading = document.createElement("div");
    heading.className = "meal-card-heading";
    heading.innerHTML = `<span>${meal.emoji}</span><div><small>${meal.key.toUpperCase()}</small><h3>${meal.label}のおすすめ</h3></div>`;
    mealSection.appendChild(heading);
    mealSection.appendChild(renderFoodCard(food, true));
    card.appendChild(mealSection);

    showRecommendationStatus(`${meal.label} · ${data.source === "internet-ai" ? "AIおすすめ" : "天気と時間に合わせたおすすめ"} · 今日は1品を表示しています。`);
  } catch (error) {
    showRecommendationStatus(error.message, true);
  } finally {
    button.disabled = false;
    button.querySelector("span").textContent = "おすすめをもう一度選ぶ";
  }
}
async function openFoodDetail(id) {
  try {
    const response = await fetch(`/api/foods/${encodeURIComponent(id)}`);
    const food = await response.json();
    if (!response.ok) throw new Error(food.error || "Recipe not found");
    const ingredients = (food.ingredients || []).map(item =>
      `<li><span>${escapeHtml(item.name)}</span><b>${escapeHtml(item.amount)}</b></li>`
    ).join("");
    const steps = (food.steps || []).map((step, index) =>
      `<li><span class="step-number">${index + 1}</span><p>${escapeHtml(step)}</p></li>`
    ).join("");
    const sourceLinks = (food.discoverySources || []).filter(source => /^https:\/\//i.test(source.url || "")).map(source =>
      `<li><a href="${escapeHtml(source.url)}" target="_blank" rel="noopener">${escapeHtml(source.title || source.type || "Recipe source")} ↗</a></li>`
    ).join("");
    const photoCredit = food.imageMetadata?.sourceUrl
      ? `<p class="image-credit-detail">Photo: <a href="${escapeHtml(food.imageMetadata.sourceUrl)}" target="_blank" rel="noopener">${escapeHtml(food.imageMetadata.source || "Image source")}</a> · ${escapeHtml(food.imageMetadata.author || "Author information on source page")} · License: ${escapeHtml(food.imageMetadata.license || "Check source")}</p>` : "";
    $("foodModalContent").innerHTML = `
      <div class="detail-image">${safeImage(food.image, food.emoji, food.name)}</div>
      ${photoCredit}
      <div class="detail-content">
        <span class="eyebrow">${escapeHtml(food.nameJa || "RECIPE")}</span>
        <h2 id="foodModalTitle">${escapeHtml(food.name)}</h2>
        <p class="detail-description">${escapeHtml(food.description)}</p>
        <div class="food-facts detail-facts">
          <span>◷ ${Number(food.minutes) > 0 ? Number(food.minutes) + " min" : "Time varies"}</span><span>♨ ${Number(food.calories) > 0 ? Number(food.calories) + " kcal" : "Not listed"}</span>
          <span>${Number(food.budget) > 0 ? "¥" + Number(food.budget) : "Price varies"}</span><span>${escapeHtml(food.difficulty || "Check source")}</span>
        </div>
        <h3>材料</h3>
        <ul class="ingredient-list">${ingredients}</ul>
        <h3>作り方</h3>
        <ol class="cooking-steps">${steps || "<li>Reliable cooking steps were not found. Please open the recipe sources below.</li>"}</ol>
        ${sourceLinks ? `<h3>参考リンク</h3><ul class="discovery-source-list">${sourceLinks}</ul>` : ""}
        <p class="recipe-note">※ 調理時間・カロリー・費用は、出典に明記がない場合は未確認です。材料・調理方法は出典リンクも確認してください。鶏肉や魚などは中心まで十分に加熱してください。</p>
      </div>`;
    $("foodModal").hidden = false;
    document.body.classList.add("modal-open");
  } catch (error) {
    showRecommendationStatus(error.message, true);
  }
}
function closeFoodDetail() {
  $("foodModal").hidden = true;
  document.body.classList.remove("modal-open");
}
$("recommendButton").addEventListener("click", loadRecommendation);
$("recommendationCard").addEventListener("click", event => {
  const button = event.target.closest("[data-food-id]");
  if (button) openFoodDetail(button.dataset.foodId);
});
$("foodModal").addEventListener("click", event => {
  if (event.target.closest("[data-close-food]")) closeFoodDetail();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !$("foodModal").hidden) closeFoodDetail();
});


// Dedicated conversational AI for food ideas; separate from the automatic daily menu.
const assistantForm = $("foodAssistantForm");
const assistantMessages = $("foodAssistantMessages");
function addAssistantMessage(text, role) {
  const node = document.createElement("div");
  node.className = `assistant-message ${role === "user" ? "assistant-user" : "assistant-reply"}`;
  node.textContent = text; assistantMessages.append(node); assistantMessages.scrollTop = assistantMessages.scrollHeight;
}
assistantForm?.addEventListener("submit", async event => {
  event.preventDefault();
  const input = $("foodAssistantInput"); const button = $("foodAssistantSend");
  const message = input.value.trim(); if (!message) return;
  addAssistantMessage(message, "user"); input.value = ""; input.disabled = true; button.disabled = true; button.textContent = "考えています…";
  const pending = document.createElement("div"); pending.className = "assistant-message assistant-reply assistant-pending"; pending.textContent = "あなたに合う料理を考えています…"; assistantMessages.append(pending);
  try {
    const response = await fetch("/api/food-assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, weather: state.weatherCode, temperature: state.temperature }) });
    const data = await response.json(); if (!response.ok) throw new Error(data.error || "AIに接続できませんでした。");
    pending.remove(); addAssistantMessage(data.reply, "assistant");
  } catch (error) { pending.remove(); addAssistantMessage(`${error.message} .env の GROQ_API_KEY とネットワークを確認してください。`, "assistant"); }
  finally { input.disabled = false; button.disabled = false; button.textContent = "AIに相談する →"; input.focus(); }
});


/*
 * First-visit flow: ask the browser for location as soon as the home page loads.
 * After permission is granted, weather and today's food recommendation load automatically.
 * If permission is denied, the page remains usable and the user can retry with the GPS buttons.
 */
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => useGPS(), { once: true });
} else {
  useGPS();
}
