(() => {
  const $ = id => document.getElementById(id);
  const modal = $("accountModal");
  if (!modal) return;
  let activeUser = null;
  const message = (text, error = false) => {
    $("accountMessage").textContent = text;
    $("accountMessage").classList.toggle("is-error", error);
  };
  async function api(url, options = {}) {
    const response = await fetch(url, {
      credentials: "same-origin",
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Request failed. Please try again.");
    return data;
  }
  function showTab(tab) {
    $("accountLoginForm").hidden = tab !== "login";
    $("accountRegisterForm").hidden = tab !== "register";
    modal.querySelectorAll("[data-auth-tab]").forEach(button => button.classList.toggle("active", button.dataset.authTab === tab));
    message("");
  }
  function renderUser(user) {
    activeUser = user || null;
    $("accountAuthView").hidden = Boolean(user);
    $("accountProfileView").hidden = !user;
    $("accountTitle").textContent = user ? "My Account" : "Welcome to Rakushoku";
    if (user) {
      $("accountProfileName").value = user.name;
      $("accountProfileEmail").value = user.email;
      $("accountAvatar").textContent = (user.name || "楽").slice(0, 1).toUpperCase();
      const photo = $("accountAvatarPhoto");
      if (photo) {
        photo.hidden = !user.avatarUrl;
        photo.src = user.avatarUrl ? `${user.avatarUrl}?v=${Date.now()}` : "";
        $("accountAvatar").hidden = Boolean(user.avatarUrl);
      }
      loadFavorites();
    } else {
      showTab("login");
      if ($("accountAvatarPhoto")) { $("accountAvatarPhoto").hidden = true; $("accountAvatar").hidden = false; }
    }
    const trigger = $("accountOpenButton");
    if (trigger) trigger.querySelector("span").textContent = user ? user.name : "My Account";
  }

  const escapeHtml = value => String(value || "").replace(/[&<>"']/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[ch]));
  async function loadFavorites() {
    if (!activeUser) return;
    try {
      const data = await api("/api/account/favorites");
      $("favoriteFoodsList").innerHTML = (data.foods || []).map(item => `<div class="account-favorite-item">${item.imageUrl ? `<img src="${escapeHtml(item.imageUrl)}" alt="">` : `<span class="favorite-food-placeholder">🍱</span>`}<strong>${escapeHtml(item.nameJa)}</strong><button type="button" data-remove-food="${item.id}">削除</button></div>`).join("") || '<p class="account-hint">保存した料理はまだありません。</p>';
      $("favoritePlacesList").innerHTML = (data.places || []).map(item => `<div class="account-favorite-item"><span class="favorite-food-placeholder">📍</span><div><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.address)}</small>${item.googleMapsUri ? `<a href="${escapeHtml(item.googleMapsUri)}" target="_blank" rel="noopener">Google Mapsで開く</a>` : ""}</div><button type="button" data-remove-place="${item.id}">削除</button></div>`).join("") || '<p class="account-hint">保存したお店はまだありません。</p>';
    } catch (error) { message(error.message, true); }
  }
  $("favoriteFoodForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    const nameJa = new FormData(event.currentTarget).get("nameJa").toString().trim();
    try {
      await api("/api/account/favorites/foods", { method: "POST", body: JSON.stringify({ foodKey: nameJa.toLowerCase(), nameJa }) });
      event.currentTarget.reset(); await loadFavorites(); message("料理をお気に入りに保存しました。");
    } catch (error) { message(error.message, true); }
  });
  $("favoritePlaceSearchForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    const query = new FormData(event.currentTarget).get("query").toString().trim();
    const target = $("favoritePlaceResults");
    target.innerHTML = '<p class="account-hint">Google Mapsで検索中...</p>';
    try {
      const data = await api(`/api/places/search?q=${encodeURIComponent(query)}`);
      target.innerHTML = (data.places || []).map(place => `<div class="account-place-result"><div class="favorite-food-placeholder">📍</div><div class="account-place-info"><strong>${escapeHtml(place.name)}</strong><small>${escapeHtml(place.address)}</small></div><button type="button" data-save-place="${escapeHtml(place.placeId)}">保存</button></div>`).join("") || '<p class="account-hint">お店が見つかりませんでした。</p>';
      target.querySelectorAll("[data-save-place]").forEach(button => button.addEventListener("click", async () => {
        const place = data.places.find(p => p.placeId === button.dataset.savePlace);
        try {
          await api("/api/account/favorites/places", { method: "POST", body: JSON.stringify(place) });
          await loadFavorites(); message("お店をお気に入りに保存しました。");
        } catch (error) { message(error.message, true); }
      }));
    } catch (error) { target.innerHTML = `<p class="account-message is-error">${escapeHtml(error.message)}</p>`; }
  });
  document.addEventListener("click", async event => {
    const foodButton = event.target.closest("[data-remove-food]");
    const placeButton = event.target.closest("[data-remove-place]");
    try {
      if (foodButton) { await api(`/api/account/favorites/foods/${foodButton.dataset.removeFood}`, { method: "DELETE" }); await loadFavorites(); }
      if (placeButton) { await api(`/api/account/favorites/places/${placeButton.dataset.removePlace}`, { method: "DELETE" }); await loadFavorites(); }
    } catch (error) { message(error.message, true); }
  });

  async function refreshUser() {
    try {
      const data = await api("/api/auth/me");
      renderUser(data.user);
    } catch {
      renderUser(null);
    }
  }
  async function openAccount() {
    modal.hidden = false;
    document.body.classList.add("account-open");
    await refreshUser();
    message("");
  }
  function closeAccount() {
    modal.hidden = true;
    document.body.classList.remove("account-open");
  }
  $("accountOpenButton")?.addEventListener("click", openAccount);
  modal.querySelectorAll("[data-account-close]").forEach(el => el.addEventListener("click", closeAccount));
  modal.querySelectorAll("[data-auth-tab]").forEach(button => button.addEventListener("click", () => showTab(button.dataset.authTab)));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !modal.hidden) closeAccount();
  });
  $("accountLoginForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      const data = await api("/api/auth/login", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      renderUser(data.user);
      message("ログインしました。ようこそ！");
      form.reset();
    } catch (error) { message(error.message, true); }
    finally { button.disabled = false; }
  });
  $("accountRegisterForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      const data = await api("/api/auth/register", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      renderUser(data.user);
      message("アカウントを作成しました！");
      form.reset();
    } catch (error) { message(error.message, true); }
    finally { button.disabled = false; }
  });
  $("accountAvatarInput")?.addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 2 * 1024 * 1024) {
      message("JPG、PNG、WebP形式で2MB以下の画像を選択してください。", true);
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = await api("/api/auth/avatar", { method: "POST", body: JSON.stringify({ dataUrl: reader.result }) });
        renderUser(data.user);
        message("プロフィール写真を保存しました。");
      } catch (error) { message(error.message, true); }
    };
    reader.onerror = () => message("画像を読み込めませんでした。", true);
    reader.readAsDataURL(file);
  });

  document.addEventListener("click", async event => {
    const button = event.target.closest("[data-save-food]");
    if (!button) return;
    if (!activeUser) { await openAccount(); message("料理を保存するにはログインしてください。"); return; }
    try {
      await api("/api/account/favorites/foods", { method: "POST", body: JSON.stringify({
        foodKey: button.dataset.foodKey,
        nameJa: button.dataset.foodName,
        imageUrl: button.dataset.foodImage || null
      }) });
      await loadFavorites();
      message("お気に入りに保存しました。");
      button.textContent = "♥ Saved";
      button.disabled = true;
    } catch (error) { message(error.message, true); }
  });

  $("accountProfileForm").addEventListener("submit", async event => {
    event.preventDefault();
    try {
      const data = await api("/api/auth/profile", { method: "PATCH", body: JSON.stringify({ name: $("accountProfileName").value }) });
      renderUser(data.user);
      message("プロフィールを保存しました。");
    } catch (error) { message(error.message, true); }
  });
  $("accountPasswordForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const data = await api("/api/auth/password", { method: "PATCH", body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      form.reset();
      renderUser(null);
      showTab("login");
      message(data.message || "パスワードを変更しました。もう一度ログインしてください。");
    } catch (error) { message(error.message, true); }
  });
  $("accountLogoutButton").addEventListener("click", async () => {
    try {
      await api("/api/auth/logout", { method: "POST", body: "{}" });
      renderUser(null);
      message("ログアウトしました。");
    } catch (error) { message(error.message, true); }
  });
  refreshUser();
})();
