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
import { openOverlay } from "./ui/components/overlay.js";
import { h } from "./ui/views/shared.js";
import { mountShell } from "./ui/shell.js";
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
  [realityView.id]: realityView
});

const DEFAULT_ROUTE = dashboardView.id;
const SECONDARY = new Set(["goals", "review", "calendar", "journal", "settings", "reminders", "shopping", "progress", "habits", "milestones", "reality"]);

function updateNavigation(route, navLinks, mobileSectionLabel, shell) {
  for (const link of navLinks) {
    const isActive = link.dataset.route === route.id;
    link.classList.toggle("active", isActive);
    if (isActive) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  const more = document.getElementById("nav-more");
  if (more) more.classList.toggle("active", SECONDARY.has(route.id));
  for (const link of document.querySelectorAll(".sidebar-secondary-link[data-route]")) {
    link.classList.toggle("active", link.dataset.route === route.id);
  }
  if (mobileSectionLabel) mobileSectionLabel.textContent = route.label;
  if (shell) shell.dataset.activeRoute = route.id;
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
    toggle.textContent = dark ? "Light mode" : "Dark mode";
    toggle.setAttribute("aria-pressed", dark ? "true" : "false");
  }
}

async function initApp() {
  startTheme();
  syncThemeControls();
  document.getElementById("toggle-theme")?.addEventListener("click", () => {
    setThemePreference(resolvedTheme() === "dark" ? "light" : "dark");
    syncThemeControls();
  });
  const shell = document.getElementById("app-shell");
  const contentContainer = document.getElementById("app-content");
  const mobileSectionLabel = document.getElementById("mobile-section-label");
  const navLinks = Array.from(document.querySelectorAll(".nav-link[data-route]"));
  if (!contentContainer) throw new Error("Missing #app-content mount element.");
  document.getElementById("nav-more")?.addEventListener("click", () => {
    const progress = [
      ["Progress Journal", "#/progress"],
      ["Consistency", "#/habits"],
      ["Milestones", "#/milestones"],
      ["Reality Check", "#/reality"]
    ];
    const destinations = [
      ["Shopping", "#/shopping"],
      ["Reminders", "#/reminders"],
      ["Timeline", "#/journal"],
      ["Goals", "#/goals"],
      ["Calendar", "#/calendar"],
      ["Weekly Review", "#/review"],
      ["Settings", "#/settings"]
    ];
    const links = (items) => h("div", { className: "shortcut-grid" }, ...items.map(([label, href]) =>
      h("a", { className: "ghost-link", href, textContent: label })
    ));
    openOverlay("More", h("div", { className: "stack" },
      h("p", { className: "section-heading", textContent: "Personal progress" }),
      links(progress),
      h("p", { className: "section-heading", textContent: "Everything else" }),
      links(destinations),
      h("button", {
        type: "button", className: "btn",
        textContent: resolvedTheme() === "dark" ? "Use light mode" : "Use dark mode",
        onclick: () => {
          setThemePreference(resolvedTheme() === "dark" ? "light" : "dark");
          syncThemeControls();
        }
      })
    ), undefined, { kind: "menu" });
  });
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
  router = createRouter({
    routes,
    defaultRoute: DEFAULT_ROUTE,
    onRouteChange(route, { isInitial }) {
      currentRoute = route.id;
      updateNavigation(route, navLinks, mobileSectionLabel, shell);
      renderView(route, contentContainer);
      if (!isInitial) window.scrollTo({ top: 0, behavior: "auto" });
    }
  });
  document.querySelector(".skip-link")?.addEventListener("click", (e) => { e.preventDefault(); contentContainer.focus(); });
  router.start();
  mountShell({ getRoute: () => currentRoute });
  paintOwner();
  ensureOwner().then((owner) => paintOwner(owner.name)).catch(() => paintOwner());
  retireObsoleteAiData().catch(() => {});
  registerServiceWorker();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initApp, { once: true });
else initApp();
