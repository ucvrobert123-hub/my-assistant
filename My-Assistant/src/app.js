import { ROUTES, getRoute } from "./router.js";
import { openDB } from "./db/indexedDb.js";
import { renderDashboard } from "./views/dashboard.js";
import { renderFinance } from "./views/finance.js";
import { renderHealth } from "./views/health.js";
import { renderSettings } from "./views/settings.js";

const VIEW_MAP = {
  "/dashboard": renderDashboard,
  "/finance": renderFinance,
  "/health": renderHealth,
  "/settings": renderSettings,
};

async function render() {
  const route = getRoute();
  const app = document.getElementById("app");
  const current = ROUTES.find((r) => r.path === route) || ROUTES[0];

  const navHtml = ROUTES.map(
    (r) => `<a class="nav-link ${r.path === route ? "is-active" : ""}" href="#${r.path}">${r.label}</a>`
  ).join("");

  app.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar" id="sidebar">
        <div style="font-weight:700;margin-bottom:16px;">My Assistant</div>
        <nav>${navHtml}</nav>
      </aside>
      <div class="main">
        <header style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <button class="mobile-menu-toggle" id="menuBtn" aria-label="Menu">☰</button>
            <strong>My Assistant</strong>
          </div>
          <span>${current.label}</span>
        </header>
        <section style="margin-top:20px;">
          <div style="font-size:12px;letter-spacing:0.08em;color:var(--muted);">WORKSPACE</div>
          <h1 style="margin:6px 0;">${current.label}</h1>
          <div id="viewRoot"></div>
        </section>
      </div>
    </div>
  `;

  const sidebar = document.getElementById("sidebar");
  document.getElementById("menuBtn")?.addEventListener("click", () => sidebar?.classList.toggle("is-open"));
  sidebar?.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => sidebar.classList.remove("is-open")));

  const viewRoot = document.getElementById("viewRoot");
  try {
    await openDB();
    await (VIEW_MAP[route] || renderDashboard)(viewRoot);
  } catch (err) {
    if (viewRoot) viewRoot.textContent = "Eroare la inițializarea bazei locale.";
  }
}

window.addEventListener("hashchange", render);
window.addEventListener("DOMContentLoaded", render);
