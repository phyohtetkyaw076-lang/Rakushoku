(() => {
  const $ = id => document.getElementById(id);
  const api = async (url, options = {}) => {
    const response = await fetch(url, { credentials: "same-origin", ...options, headers: { "Content-Type": "application/json", ...(options.headers || {}) } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Request failed. Please try again.");
    return data;
  };
  const esc = value => String(value || "").replace(/[&<>"']/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[ch]));
  const note = (text, error = false) => { const el = $("authMessage") || $("memberMessage"); if (el) { el.textContent = text; el.style.color = error ? "#ffb6c5" : "#a8f0d0"; } };
  if ($("loginForm")) {
    const tabs = document.querySelectorAll("[data-tab]");
    tabs.forEach(tab => tab.addEventListener("click", () => { tabs.forEach(x => x.classList.toggle("active", x === tab)); $("loginForm").hidden = tab.dataset.tab !== "login"; $("registerForm").hidden = tab.dataset.tab !== "register"; note(""); }));
    $("loginForm").addEventListener("submit", async e => { e.preventDefault(); try { await api("/api/auth/login", { method:"POST", body:JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))) }); location.href = "/"; } catch (err) { note(err.message, true); } });
    $("registerForm").addEventListener("submit", async e => { e.preventDefault(); try { await api("/api/auth/register", { method:"POST", body:JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))) }); location.href = "/"; } catch (err) { note(err.message, true); } });
  }
  if ($("profileForm")) {
    let user = null;
    const renderUser = value => { user = value; $("memberName").value = value.name; $("memberEmail").value = value.email; $("memberAvatar").textContent = (value.name || "楽").slice(0,1).toUpperCase(); const photo = $("memberAvatarPhoto"); photo.hidden = !value.avatarUrl; photo.src = value.avatarUrl ? `${value.avatarUrl}?v=${Date.now()}` : ""; $("memberAvatar").hidden = Boolean(value.avatarUrl); };
    const load = async () => { const data = await api("/api/account/favorites"); $("foodList").innerHTML = (data.foods || []).map(item => `<div class="member-item">${item.imageUrl ? `<img src="${esc(item.imageUrl)}" alt="">` : '<span class="placeholder">🍱</span>'}<strong>${esc(item.nameJa)}</strong><button type="button" data-delete-food="${item.id}">Remove</button></div>`).join("") || '<p class="member-muted">No saved foods yet.</p>'; $("placeList").innerHTML = (data.places || []).map(item => `<div class="member-item"><span class="placeholder">📍</span><strong>${esc(item.name)}<small class="member-muted">${esc(item.address)}</small></strong><button type="button" data-delete-place="${item.id}">Remove</button></div>`).join("") || '<p class="member-muted">No saved restaurants yet.</p>'; };
    (async () => { try { const data = await api("/api/auth/me"); if (!data.user) { location.href = "/login.html"; return; } renderUser(data.user); await load(); } catch { location.href = "/login.html"; } })();
    $("profileForm").addEventListener("submit", async e => { e.preventDefault(); try { const data = await api("/api/auth/profile", { method:"PATCH", body:JSON.stringify({ name:$("memberName").value }) }); renderUser(data.user); note("Profile saved."); } catch (err) { note(err.message, true); } });
    $("avatarFile").addEventListener("change", e => { const file = e.target.files?.[0]; if (!file) return; if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 2*1024*1024) { note("Choose JPG, PNG or WebP up to 2MB.", true); e.target.value = ""; return; } const reader = new FileReader(); reader.onload = async () => { try { const data = await api("/api/auth/avatar", { method:"POST", body:JSON.stringify({ dataUrl:reader.result }) }); renderUser(data.user); note("Profile photo saved."); } catch (err) { note(err.message, true); } }; reader.readAsDataURL(file); });
    $("addFoodForm").addEventListener("submit", async e => { e.preventDefault(); const nameJa = new FormData(e.currentTarget).get("nameJa").toString().trim(); try { await api("/api/account/favorites/foods", { method:"POST", body:JSON.stringify({ foodKey:nameJa.toLowerCase(), nameJa }) }); e.currentTarget.reset(); await load(); note("Food saved to your favorites."); } catch (err) { note(err.message, true); } });
    document.addEventListener("click", async e => { const f = e.target.closest("[data-delete-food]"); const p = e.target.closest("[data-delete-place]"); try { if (f) { await api(`/api/account/favorites/foods/${f.dataset.deleteFood}`, { method:"DELETE" }); await load(); } if (p) { await api(`/api/account/favorites/places/${p.dataset.deletePlace}`, { method:"DELETE" }); await load(); } } catch (err) { note(err.message, true); } });
    $("logoutButton").addEventListener("click", async () => { try { await api("/api/auth/logout", { method:"POST", body:"{}" }); location.href = "/login.html"; } catch (err) { note(err.message, true); } });
  }
})();
