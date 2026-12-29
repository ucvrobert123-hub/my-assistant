import { registerServiceWorker } from "./core/pwa.js";
import { createRouter } from "./core/router.js";
import { dashboardView } from "./ui/views/dashboardView.js";
import { financeView } from "./ui/views/financeView.js";
import { healthView } from "./ui/views/healthView.js";
import { journalView } from "./ui/views/journalView.js";
import { settingsView } from "./ui/views/settingsView.js";
import { goalCenterView } from "./ui/views/goalCenterView.js";
import { weeklyReviewView } from "./ui/views/weeklyReviewView.js";
import { activityCalendarView } from "./ui/views/activityCalendarView.js";
import { remindersView } from "./ui/views/remindersView.js";
import { planningView } from "./ui/views/planningView.js";
import { shoppingRouteView } from "./ui/views/shoppingView.js";
import { progressJournalView } from "./ui/views/progressJournalView.js";
import { habitsView } from "./ui/views/habitsView.js";
import { milestonesView } from "./ui/views/milestonesView.js";
import { realityView } from "./ui/views/realityView.js";
import { moreView } from "./ui/views/moreView.js";
import { analyticsView } from "./ui/views/analyticsView.js";
import { maybeAutoLocalBackup } from "./core/backup/localPolicy.js";
import { hydrateIcons } from "./ui/components/kit_signature.js";
import { mountShell, openCommandCenter, openQuickAdd } from "./ui/shell.js";
import { installShortcuts } from "./ui/shortcuts.js";
import { readPrefs } from "./core/prefs.js";
import { retireObsoleteAiData } from "./core/ai-retire.js";
import { resolvedTheme, setThemePreference, startTheme } from "./core/theme.js";
import { ensureOwner, paintOwner } from "./core/owner.js";
import { probeDatabase, databaseTooNew, TOO_NEW_EVENT } from "./core/db/client.js";
import { showDatabaseTooNew } from "./ui/compatibility.js";

const routes = Object.freeze({
  [dashboardView.id]: dashboardView,
  [financeView.id]: financeView,
  [healthView.id]: healthView,
  [settingsView.id]: settingsView,
  [journalView.id]: journalView,
  [goalCenterView.id]: goalCenterView,
  [weeklyReviewView.id]: weeklyReviewView,
  [activityCalendarView.id]: activityCalendarView,
  [remindersView.id]: remindersView,
  [planningView.id]: planningView,
  [shoppingRouteView.id]: shoppingRouteView,
  [progressJournalView.id]: progressJournalView,
  [habitsView.id]: habitsView,
  [milestonesView.id]: milestonesView,
  [realityView.id]: realityView,
  [moreView.id]: moreView,
  [analyticsView.id]: analyticsView
});

const DEFAULT_ROUTE = dashboardView.id;
const PRIMARY = new Set(["dashboard", "finance", "planning", "health"]);
const ROUTE_SPACE = Object.freeze({
  dashboard: "today", finance: "money", planning: "plan", reminders: "plan", shopping: "plan", health: "health",
  progress: "progress", habits: "progress", milestones: "progress", goals: "progress", review: "progress",
  reality: "progress", journal: "progress", calendar: "progress", analytics: "progress", settings: "system", more: "system"
});

function updateNavigation(route, navLinks, shell) {
  for (const link of navLinks) {
    const isActive = link.dataset.route === route.id || (link.id === "nav-more" && !PRIMARY.has(route.id));
    link.classList.toggle("active", isActive);
    if (link.dataset.route === route.id) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  for (const link of document.querySelectorAll(".sidebar-secondary-link[data-route]")) {
    const isActive = link.dataset.route === route.id;
    link.classList.toggle("active", isActive);
    if (isActive) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  for (const label of document.querySelectorAll("#mobile-section-label, #desktop-section-label")) label.textContent = route.label;
  if (shell) {
    shell.dataset.activeRoute = route.id;
    shell.dataset.space = ROUTE_SPACE[route.id] || "today";
  }
}

function renderView(route, contentContainer) {
  contentContainer.querySelector(".view .stack")?.dispatchEvent(new Event("dashboard-stop"));
  contentContainer.querySelector(".view .stack")?.dispatchEvent(new Event("view-stop"));
  contentContainer.querySelector(".view")?.dispatchEvent(new Event("view-stop"));
  contentContainer.replaceChildren(route.render());
  document.title = route.title;
}

function syncThemeControls() {
  const dark = resolvedTheme() === "dark";
  const toggle = document.getElementById("toggle-theme");
  if (toggle) {
    const label = toggle.querySelector(".toggle-theme__label");
    if (label) label.textContent = dark ? "Light mode" : "Dark mode";
    else toggle.textContent = dark ? "Light mode" : "Dark mode";
    toggle.setAttribute("aria-pressed", dark ? "true" : "false");
  }
}

async function initApp() {
  hydrateIcons();
  startTheme();
  syncThemeControls();
  document.getElementById("toggle-theme")?.addEventListener("click", () => {
    setThemePreference(resolvedTheme() === "dark" ? "light" : "dark");
    syncThemeControls();
  });
  addEventListener("my-assistant:theme", syncThemeControls);
  const shell = document.getElementById("app-shell");
  const contentContainer = document.getElementById("app-content");
  const navLinks = Array.from(document.querySelectorAll(".nav-link[data-route]"));
  if (!contentContainer) throw new Error("Missing #app-content mount element.");
  let router = null;
  // A newer app version may upgrade the database from another tab while this one is open.
  addEventListener(TOO_NEW_EVENT, () => { router?.stop(); showDatabaseTooNew(databaseTooNew()); });
  const probe = await probeDatabase();
  if (probe.tooNew) {
    showDatabaseTooNew(probe.error);
    registerServiceWorker();
    return;
  }
  let currentRoute = DEFAULT_ROUTE;
  const startRoute = readPrefs().startRoute;
  if (!location.hash && startRoute !== DEFAULT_ROUTE && routes[startRoute]) history.replaceState(null, "", `#/${startRoute}`);
  router = createRouter({
    routes,
    defaultRoute: DEFAULT_ROUTE,
    onRouteChange(route, { isInitial }) {
      currentRoute = route.id;
      updateNavigation(route, navLinks, shell);
      renderView(route, contentContainer);
      if (!isInitial) window.scrollTo({ top: 0, behavior: "auto" });
    }
  });
  document.querySelector(".skip-link")?.addEventListener("click", (e) => { e.preventDefault(); contentContainer.focus(); });
  router.start();
  mountShell({ getRoute: () => currentRoute });
  installShortcuts({ openSearch: openCommandCenter, openQuick: openQuickAdd });
  paintOwner();
  ensureOwner().then((owner) => paintOwner(owner.name)).catch(() => paintOwner());
  retireObsoleteAiData().catch(() => {});
  registerServiceWorker();
  navigator.serviceWorker?.addEventListener("message", (event) => {
    if (event.data?.type === "open-route" && typeof event.data.href === "string") location.hash = event.data.href.startsWith("#") ? event.data.href : "#/dashboard";
  });
  maybeAutoLocalBackup().catch(() => {});
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initApp, { once: true });
else initApp();
