// Rakushoku v5.1 — navigation and hero shortcuts
document.addEventListener("DOMContentLoaded", () => {
  const nav = document.getElementById("mainNavigation");
  const menu = document.getElementById("mobileMenuButton");
  const searchButton = document.getElementById("headerSearchButton");
  const heroButton = document.getElementById("heroFindFoodButton");
  const placeInput = document.getElementById("placeInput");
  const searchPanel = document.getElementById("search-panel");
  const daily = document.getElementById("dailyRecommendation");

  menu?.addEventListener("click", () => {
    const isOpen = nav?.classList.toggle("is-open") ?? false;
    menu.setAttribute("aria-expanded", String(isOpen));
    menu.textContent = isOpen ? "×" : "☰";
  });

  nav?.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
      nav.classList.remove("is-open");
      menu?.setAttribute("aria-expanded", "false");
      if (menu) menu.textContent = "☰";
      nav.querySelectorAll("a").forEach(item => item.classList.remove("active"));
      link.classList.add("active");
    });
  });

  searchButton?.addEventListener("click", () => {
    searchPanel?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(() => placeInput?.focus(), 450);
  });

  heroButton?.addEventListener("click", () => {
    searchPanel?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(() => placeInput?.focus(), 450);
  });
});
