import { h } from "./views/shared.js";
import { openOverlay, openMenu, toast, confirmAction } from "./components/overlay.js";
import { formSheet, input, select } from "./components/forms.js";
import { svgIcon } from "./components/kit_signature.js";
import { searchCommands, openProgressForm, clearSearchSession } from "../commands/registry.js";
import { load, post, writableAccounts } from "../finance/service.js";
import { unreadCount, listNotifications, markRead, markAllRead, recoverBrowserNotifications } from "../notifications/center.js";
import { evaluateRules } from "../rules/engine.js";
import { on, onRemoteChange } from "../core/events.js";
import { saveWeightRecord } from "./views/profileView.js";
import { loadFood, logMeal } from "../health/nutrition.js";
import { rank } from "./views/foodTools.js";
import { createReminder } from "../reminders/reminders.js";
import { createTask, TASK_RECURRENCE } from "../tasks/tasks.js";
import { createList } from "../shopping/lists.js";
import { persistList } from "./views/shoppingView.js";
import { todayIso } from "../core/locale.js";

const FAB = { idle: "idle", armed: "armed", open: "open" };
const RECENT_KEY = "my-assistant-recent-searches";

export function readRecentSearches() {
  try {
    const rows = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(rows) ? rows.filter((r) => typeof r === "string" && r.trim()).slice(0, 5) : [];
  } catch {
    return [];
  }
}

function rememberSearch(text) {
  const query = String(text || "").trim();
  if (query.length < 2) return;
  const rows = [query, ...readRecentSearches().filter((r) => r.toLowerCase() !== query.toLowerCase())].slice(0, 5);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(rows)); } catch { /* private mode */ }
}

export function clearRecentSearches() {
  try { localStorage.removeItem(RECENT_KEY); } catch { /* private mode */ }
}
const FAB_ARM_MS = 2500;
let fabState = FAB.idle;
let fabArmTimer = 0;
let fabArmToken = 0;
let commandOpen = false;
let fabButton = null;

async function refreshBadge() {
  const count = await unreadCount();
  for (const el of document.querySelectorAll("[data-notify-count]")) {
    el.textContent = count ? String(count) : "";
    el.hidden = !count;
  }
}

function paintFab() {
  if (!fabButton) return;
  fabButton.dataset.state = fabState;
  fabButton.setAttribute("aria-pressed", fabState === FAB.armed ? "true" : "false");
  fabButton.setAttribute("aria-expanded", fabState === FAB.open ? "true" : "false");
  fabButton.setAttribute("aria-label", fabState === FAB.armed ? "Open search" : "Activate search");
}

function setFabState(next) {
  fabState = next;
  paintFab();
}

function clearFabTimer() {
  if (!fabArmTimer) return;
  clearTimeout(fabArmTimer);
  fabArmTimer = 0;
}

function resetFab() {
  clearFabTimer();
  fabArmToken += 1;
  setFabState(FAB.idle);
}

function armFab() {
  clearFabTimer();
  const token = ++fabArmToken;
  setFabState(FAB.armed);
  fabArmTimer = setTimeout(() => {
    fabArmTimer = 0;
    if (token !== fabArmToken || fabState !== FAB.armed) return;
    resetFab();
  }, FAB_ARM_MS);
}

export async function openNotifications() {
  await evaluateRules();
  const notes = await listNotifications();
  const list = h("div", { className: "stack" },
    h("div", { className: "row" },
      h("button", { type: "button", className: "btn", textContent: "Mark all read", onclick: async () => { await markAllRead(); toast("Notifications marked read."); await openNotifications(); } })
    ),
    ...(notes.length ? notes.map((n) => h("button", {
      type: "button", className: `timeline-item${n.read ? "" : " is-unread"}`,
      onclick: async () => { await markRead(n.id); location.hash = n.href || "#/dashboard"; }
    },
      h("div", { className: "timeline-item__meta" }, h("span", { className: "badge-domain", textContent: n.type }), h("span", { textContent: n.createdAt.slice(0, 16).replace("T", " ") })),
      h("strong", { textContent: n.title }),
      h("span", { className: "kpi-sub", textContent: n.body || "" })
    )) : [h("p", { className: "empty-state", textContent: "No notifications yet." })])
  );
  openOverlay("Notifications", list, refreshBadge, { kind: "detail" });
  await refreshBadge();
}

export async function openCommandCenter() {
  if (commandOpen || document.querySelector("dialog.overlay--command[open]")) return;
  commandOpen = true;
  clearFabTimer();
  fabArmToken += 1;
  setFabState(FAB.open);
  const field = h("input", { className: "field search-field", ariaLabel: "Search commands and records", placeholder: "Search records or type a command", autocomplete: "off" });
  const list = h("div", { className: "stack search-results", role: "listbox", ariaLabel: "Search results" });
  let hits = [];
  let active = 0;
  const close = () => overlayClose();
  const paint = () => {
    const buttons = [...list.querySelectorAll(".search-hit")];
    buttons.forEach((button, index) => button.classList.toggle("is-active", index === active));
    buttons[active]?.scrollIntoView({ block: "nearest" });
  };
  let drawn = 0;
  const session = {};
  let latest = Promise.resolve();
  const draw = () => (latest = drawNow());
  const group = (title, items, offset) => h("div", { className: "stack-xs search-group", role: "group", ariaLabel: title },
    h("p", { className: "section-heading", textContent: title, ariaHidden: "true" }),
    ...items.map((item, index) => resultButton(item, offset + index)));
  const drawNow = async () => {
    const query = field.value.trim();
    const ticket = ++drawn;
    const found = await searchCommands(field.value, session);
    if (ticket !== drawn) return;
    active = 0;
    if (!query) {
      const recent = readRecentSearches().map((text) => ({ kind: "recent", type: "Recent", title: text, run: () => { field.value = text; return flush(); }, keepOpen: true }));
      hits = [...recent, ...found.slice(0, 16)];
      list.replaceChildren(
        recent.length ? group("Recent searches", recent, 0) : null,
        group("Actions", found.slice(0, 16), recent.length)
      );
      paint();
      return;
    }
    hits = found.slice(0, 24);
    if (!hits.length) {
      list.replaceChildren(h("p", { className: "empty-state", textContent: "No matching records or commands." }));
      return;
    }
    const commands = hits.filter((item) => item.kind === "command");
    const records = hits.filter((item) => item.kind !== "command");
    list.replaceChildren(
      commands.length ? group("Actions", commands, 0) : null,
      records.length ? group("Records", records, commands.length) : null
    );
    paint();
  };
  const choose = async (item) => {
    if (!item) return;
    if (item.keepOpen) { await item.run(); field.focus(); return; }
    rememberSearch(field.value);
    close();
    await item.run?.();
  };
  const resultButton = (item, index) => h("button", {
    type: "button", className: "search-hit", role: "option",
    onclick: async () => { try { await choose(item); } catch (e) { toast(e.message, "error"); } }
  },
    h("span", { className: "badge-domain", textContent: item.type || (item.kind === "command" ? "Command" : "Record") }),
    h("strong", { textContent: item.title || item.label }),
    item.detail ? h("span", { className: "kpi-sub", textContent: item.detail }) : null
  );
  let typing = 0;
  const flush = () => { clearTimeout(typing); typing = 0; return draw(); };
  field.oninput = () => { clearTimeout(typing); typing = setTimeout(() => { flush().catch((e) => toast(e.message, "error")); }, 120); };
  field.onkeydown = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); active = Math.min(active + 1, Math.max(hits.length, 1) - 1); paint(); }
    if (e.key === "ArrowUp") { e.preventDefault(); active = Math.max(active - 1, 0); paint(); }
    if (e.key === "Enter") {
      e.preventDefault();
      // Enter waits for the results of what was typed, not the previous query.
      Promise.resolve(typing ? flush() : latest).then(() => choose(hits[active])).catch((err) => toast(err.message, "error"));
    }
  };
  const refreshSearch = () => {
    clearSearchSession(session);
    draw().catch((e) => toast(e.message, "error"));
  };
  const stopLocal = on("*", (payload) => {
    if (String(payload.type || "").startsWith("notification.")) return;
    refreshSearch();
  });
  const stopRemote = onRemoteChange(refreshSearch);
  const overlayClose = openOverlay("Search", h("div", { className: "stack search-panel" }, field, list), () => {
    commandOpen = false;
    resetFab();
    stopLocal();
    stopRemote();
  }, { kind: "command" });
  await draw();
  field.focus();
}

/** Records income or an expense: amount first, then an optional note, category and date. */
export async function openMoneyForm(type = "expense") {
  const data = await load();
  const accounts = writableAccounts(data.accounts);
  if (!accounts.length) { location.hash = "#/finance"; return; }
  const categories = data.categories.filter((c) => c.kind === type && !c.archived);
  formSheet(type === "income" ? "Record income" : "Record expense", [
    input("amount", "Amount in EUR", "decimal"),
    input("description", "Note, optional"),
    select("categoryId", "Category, optional", [["", "No category"], ...categories.map((c) => [c.id, c.name])]),
    select("accountId", "Account", accounts.map((a) => [a.id, a.name])),
    h("input", { type: "date", name: "occurredOn", className: "field", ariaLabel: "Date", value: todayIso() })
  ], (id, d) => post(id, { ...d, type }), () => { location.hash = "#/finance"; });
}

export async function openQuickAdd() {
  openMenu("Quick add", [
    ["Task", () => formSheet("Add task", [
      input("title", "Task"),
      h("input", { type: "date", name: "dueDate", className: "field", ariaLabel: "Due date, optional", value: todayIso() }),
      select("priority", "Priority", [["normal", "Normal"], ["high", "High"], ["low", "Low"]]),
      select("recurrence", "Repeats", TASK_RECURRENCE)
    ], createTask, () => { location.hash = "#/planning"; })],
    ["Expense", () => openMoneyForm("expense")],
    ["Income", () => openMoneyForm("income")],
    ["Reminder", () => formSheet("Add reminder", [input("title", "Title"), h("input", { type: "date", name: "date", className: "field", ariaLabel: "Date", value: todayIso() }), h("input", { type: "time", name: "time", className: "field", ariaLabel: "Time" })], createReminder, () => { location.hash = "#/reminders"; })],
    ["Journal entry", () => openProgressForm("journal")],
    ["Habit", () => openProgressForm("habit")],
    ["Meal", async () => {
      const food = await loadFood();
      if (!food.foods.length) { location.hash = "#/health"; toast("Add a food first."); return; }
      formSheet("Log meal", [
        select("foodId", "Food", rank(food.foods, food.meal_logs).map((f) => [f.id, f.name])),
        select("meal", "Meal", ["Breakfast", "Lunch", "Dinner", "Snacks", "Other"].map((m) => [m, m])),
        input("grams", "Quantity (g)", "decimal")
      ], (id, d) => logMeal(id, { ...d, date: todayIso() }), () => { location.hash = "#/health"; });
    }],
    ["Weight record", () => formSheet("Record weight", [input("kg", "Weight in kg", "decimal"), h("input", { type: "date", name: "date", className: "field", ariaLabel: "Date", value: todayIso() }), input("waist", "Waist in cm, optional", "decimal")], saveWeightRecord, () => { location.hash = "#/health"; })],
    ["Workout", () => { location.hash = "#/health"; toast("Open Workouts to start or log a session."); }],
    ["Milestone", () => openProgressForm("milestone")],
    ["Goal", async () => {
      const { savePersonalGoal } = await import("../goals/personal.js");
      formSheet("Add personal goal", [
        input("name", "Title"), input("description", "Description, optional"),
        select("category", "Category", [["financial", "Financial"], ["health", "Health"], ["weight", "Weight"], ["nutrition", "Nutrition"], ["fitness", "Fitness"], ["productivity", "Productivity"], ["learning", "Learning"], ["personal", "Personal"], ["custom", "Custom"]]),
        input("target", "Target, optional", "decimal"), input("unit", "Unit, optional"),
        h("input", { type: "date", name: "deadline", className: "field", ariaLabel: "Deadline, optional" })
      ], savePersonalGoal, () => { location.hash = "#/goals"; });
    }],
    ["Shopping list", () => formSheet("New shopping list", [input("name", "List name")], async (id, data) => { await createList(id, data); await persistList(id); }, () => { location.hash = "#/shopping"; })],
    ["Event", async () => { const { openEventForm } = await import("./views/personalEventsView.js"); openEventForm(null, () => { location.hash = "#/calendar"; }); }]
  ]);
}

function onFabClick(event) {
  event.preventDefault();
  event.stopPropagation();
  if (fabState === FAB.open || commandOpen) return;
  if (fabState === FAB.idle) {
    armFab();
    return;
  }
  if (fabState !== FAB.armed) return;
  clearFabTimer();
  fabArmToken += 1;
  openCommandCenter();
}

export function mountShell() {
  fabButton = h("button", { type: "button", id: "search-fab", className: "search-fab", ariaLabel: "Activate search", ariaPressed: "false", ariaExpanded: "false" });
  fabButton.append(svgIcon("search", "search-fab__icon"));
  fabButton.addEventListener("click", onFabClick);
  document.body.append(fabButton);
  paintFab();

  document.getElementById("open-notify")?.addEventListener("click", openNotifications);
  document.getElementById("open-quick")?.addEventListener("click", openQuickAdd);
  document.getElementById("open-command-desktop")?.addEventListener("click", openCommandCenter);
  document.getElementById("open-notify-desktop")?.addEventListener("click", openNotifications);
  document.getElementById("open-quick-desktop")?.addEventListener("click", openQuickAdd);

  addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openCommandCenter();
    }
  });
  addEventListener("hashchange", () => {
    if (fabState === FAB.armed) resetFab();
  });
  addEventListener("pagehide", () => { clearFabTimer(); });

  // A burst of writes (an import, a checkout) runs the alert check once, after the burst.
  let rulesTimer = 0;
  const checkSoon = () => {
    clearTimeout(rulesTimer);
    rulesTimer = setTimeout(() => { evaluateRules().then(() => recoverBrowserNotifications()).then(refreshBadge).catch(() => {}); }, 400);
  };
  on("*", (payload) => {
    if (String(payload.type || "").startsWith("notification.")) { refreshBadge(); return; }
    checkSoon();
  });
  // The first check reads every store; letting the first screen load before it keeps start-up quick.
  const firstCheck = () => { evaluateRules().then(() => recoverBrowserNotifications()).then(refreshBadge).catch(() => {}); };
  if (typeof requestIdleCallback === "function") requestIdleCallback(firstCheck, { timeout: 2000 });
  else setTimeout(firstCheck, 1000);
  setInterval(() => { if (document.visibilityState === "visible") evaluateRules().then(() => recoverBrowserNotifications()).then(refreshBadge).catch(() => {}); }, 30000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkSoon(); });
}

export { confirmAction };
