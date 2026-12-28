import { h } from "./views/shared.js";
import { openOverlay, openMenu, toast, confirmAction } from "./components/overlay.js";
import { formSheet, input, select } from "./components/forms.js";
import { svgIcon } from "./components/kit_signature.js";
import { searchCommands, openProgressForm } from "../commands/registry.js";
import { unreadCount, listNotifications, markRead, markAllRead } from "../notifications/center.js";
import { evaluateRules } from "../rules/engine.js";
import { on } from "../core/events.js";
import { load, post, writableAccounts } from "../finance/service.js";
import { saveWeightRecord } from "./views/profileView.js";
import { loadFood, logMeal } from "../health/nutrition.js";
import { rank } from "./views/foodTools.js";
import { createReminder } from "../reminders/reminders.js";
import { createTask } from "../tasks/tasks.js";
import { createList } from "../shopping/lists.js";
import { persistList } from "./views/shoppingView.js";
import { todayIso } from "../core/locale.js";

const FAB = { idle: "idle", armed: "armed", open: "open" };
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
  const drawNow = async () => {
    const query = field.value.trim();
    const ticket = ++drawn;
    const found = await searchCommands(field.value, session);
    if (ticket !== drawn) return;
    hits = found;
    active = 0;
    if (!hits.length) {
      list.replaceChildren(h("p", { className: "empty-state", textContent: query ? "No matching records or commands." : "Type to search records, or pick a command." }));
      return;
    }
    if (!query) {
      list.replaceChildren(
        h("p", { className: "kpi-sub", textContent: "Type to search your records, or choose a command." }),
        ...hits.slice(0, 16).map((item, index) => resultButton(item, index))
      );
      paint();
      return;
    }
    list.replaceChildren(...hits.slice(0, 18).map((item, index) => resultButton(item, index)));
    paint();
  };
  const resultButton = (item, index) => h("button", {
    type: "button", className: "search-hit", role: "option",
    onclick: async () => { close(); try { await item.run?.(); } catch (e) { toast(e.message, "error"); } }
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
      Promise.resolve(typing ? flush() : latest).then(() => {
        const item = hits[active];
        if (!item) return;
        close();
        return item.run?.();
      }).catch((err) => toast(err.message, "error"));
    }
  };
  const overlayClose = openOverlay("Search", h("div", { className: "stack search-panel" }, field, list), () => {
    commandOpen = false;
    resetFab();
  }, { kind: "command" });
  await draw();
  field.focus();
}

export async function openQuickAdd() {
  openMenu("Quick add", [
    ["Expense", async () => {
      const data = await load();
      const accounts = writableAccounts(data.accounts);
      if (!accounts.length) { location.hash = "#/finance"; return; }
      formSheet("Record expense", [
        select("accountId", "Account", accounts.map((a) => [a.id, a.name])),
        input("amount", "Amount in EUR", "decimal"), input("description", "Note, optional")
      ], (id, d) => post(id, { ...d, type: "expense" }), () => { location.hash = "#/finance"; });
    }],
    ["Income", async () => {
      const data = await load();
      const accounts = writableAccounts(data.accounts);
      if (!accounts.length) { location.hash = "#/finance"; return; }
      formSheet("Record income", [
        select("accountId", "Account", accounts.map((a) => [a.id, a.name])),
        input("amount", "Amount in EUR", "decimal"), input("description", "Note, optional")
      ], (id, d) => post(id, { ...d, type: "income" }), () => { location.hash = "#/finance"; });
    }],
    ["Weight record", () => formSheet("Record weight", [input("kg", "Weight in kg", "decimal"), h("input", { type: "date", name: "date", className: "field", ariaLabel: "Date", value: todayIso() }), input("waist", "Waist in cm, optional", "decimal")], saveWeightRecord, () => { location.hash = "#/health"; })],
    ["Meal", async () => {
      const food = await loadFood();
      if (!food.foods.length) { location.hash = "#/health"; toast("Add a food first."); return; }
      formSheet("Log meal", [
        select("foodId", "Food", rank(food.foods, food.meal_logs).map((f) => [f.id, f.name])),
        select("meal", "Meal", ["Breakfast", "Lunch", "Dinner", "Snacks", "Other"].map((m) => [m, m])),
        input("grams", "Quantity (g)", "decimal")
      ], (id, d) => logMeal(id, { ...d, date: todayIso() }), () => { location.hash = "#/health"; });
    }],
    ["Workout", () => { location.hash = "#/health"; toast("Open Workouts to start or log a session."); }],
    ["Goal", async () => {
      const { savePersonalGoal } = await import("../goals/personal.js");
      formSheet("Add personal goal", [
        input("name", "Title"), input("description", "Description, optional"),
        select("category", "Category", [["financial", "Financial"], ["health", "Health"], ["weight", "Weight"], ["nutrition", "Nutrition"], ["fitness", "Fitness"], ["productivity", "Productivity"], ["learning", "Learning"], ["personal", "Personal"], ["custom", "Custom"]]),
        input("target", "Target, optional", "decimal"), input("unit", "Unit, optional"),
        h("input", { type: "date", name: "deadline", className: "field", ariaLabel: "Deadline, optional" })
      ], savePersonalGoal, () => { location.hash = "#/goals"; });
    }],
    ["Reminder", () => formSheet("Add reminder", [input("title", "Title"), h("input", { type: "date", name: "date", className: "field", ariaLabel: "Date", value: todayIso() }), h("input", { type: "time", name: "time", className: "field", ariaLabel: "Time" })], createReminder, () => { location.hash = "#/reminders"; })],
    ["Shopping list", () => formSheet("New shopping list", [input("name", "List name")], async (id, data) => { await createList(id, data); await persistList(id); }, () => { location.hash = "#/shopping"; })],
    ["Journal entry", () => openProgressForm("journal")],
    ["Habit", () => openProgressForm("habit")],
    ["Milestone", () => openProgressForm("milestone")],
    ["Task", () => formSheet("Add task", [input("title", "Task"), h("input", { type: "date", name: "dueDate", className: "field", ariaLabel: "Due date", value: todayIso() })], createTask, () => { location.hash = "#/planning"; })]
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

  on("*", (payload) => {
    if (String(payload.type || "").startsWith("notification.")) { refreshBadge(); return; }
    evaluateRules().then(refreshBadge).catch(() => {});
  });
  // The first check reads every store; letting the first screen load before it keeps start-up quick.
  const firstCheck = () => { evaluateRules().then(refreshBadge).catch(() => {}); };
  if (typeof requestIdleCallback === "function") requestIdleCallback(firstCheck, { timeout: 2000 });
  else setTimeout(firstCheck, 1000);
  setInterval(() => { evaluateRules().then(refreshBadge).catch(() => {}); }, 30000);
}

export { confirmAction };
