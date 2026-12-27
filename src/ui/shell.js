import { h } from "./views/shared.js";
import { openOverlay, openMenu, toast, confirmAction } from "./components/overlay.js";
import { formSheet, input, select } from "./components/forms.js";
import { searchCommands } from "../commands/registry.js";
import { unreadCount, listNotifications, markRead, markAllRead } from "../notifications/center.js";
import { evaluateRules } from "../rules/engine.js";
import { on } from "../core/events.js";
import { load } from "../finance/service.js";
import { post } from "../finance/service.js";
import { saveWeightRecord } from "./views/profileView.js";
import { loadFood, logMeal } from "../health/nutrition.js";
import { rank } from "./views/foodTools.js";
import { createReminder } from "../reminders/reminders.js";
import { createTask } from "../tasks/tasks.js";
import { createList } from "../shopping/lists.js";
import { focusShoppingList } from "./views/shoppingView.js";
import { save } from "../health/records.js";
import { todayIso } from "../core/locale.js";
import { openAssistant } from "./assistant.js";

async function refreshBadge() {
  const count = await unreadCount();
  for (const el of document.querySelectorAll("[data-notify-count]")) {
    el.textContent = count ? String(count) : "";
    el.hidden = !count;
  }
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
  const field = h("input", { className: "field", ariaLabel: "Search commands and records", placeholder: "Search or type a command" });
  const list = h("div", { className: "stack" });
  const draw = async () => {
    const results = await searchCommands(field.value);
    list.replaceChildren(...results.slice(0, 16).map((item) => h("button", {
      type: "button", className: "btn", textContent: item.label,
      onclick: async () => { close(); try { await item.run?.(); } catch (e) { toast(e.message, "error"); } }
    })));
  };
  field.oninput = () => { draw(); };
  const close = openOverlay("Search", h("div", { className: "stack" }, field, list), undefined, { kind: "command" });
  await draw();
  field.focus();
}

export async function openQuickAdd() {
  openMenu("Quick add", [
    ["Expense", async () => {
      const data = await load();
      if (!data.accounts.length) { location.hash = "#/finance"; return; }
      formSheet("Record expense", [
        select("accountId", "Account", data.accounts.map((a) => [a.id, `${a.name} (${a.currency})`])),
        input("amount", "Amount", "decimal"), input("description", "Note, optional")
      ], (id, d) => post(id, { ...d, type: "expense" }), () => { location.hash = "#/finance"; });
    }],
    ["Income", async () => {
      const data = await load();
      if (!data.accounts.length) { location.hash = "#/finance"; return; }
      formSheet("Record income", [
        select("accountId", "Account", data.accounts.map((a) => [a.id, `${a.name} (${a.currency})`])),
        input("amount", "Amount", "decimal"), input("description", "Note, optional")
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
    ["Shopping list", () => formSheet("New shopping list", [input("name", "List name")], async (id, data) => { await createList(id, data); focusShoppingList(id); }, () => { location.hash = "#/shopping"; })],
    ["Journal entry", () => formSheet("Add journal entry", [
      h("input", { type: "date", name: "date", className: "field", ariaLabel: "Journal date", value: todayIso() }),
      input("title", "Journal title"),
      input("mood", "Mood, optional"),
      h("textarea", { name: "body", className: "field", ariaLabel: "Journal entry", placeholder: "Write a private note." })
    ], async (id, d) => {
      if (!d.title?.trim() || !d.body?.trim()) throw new Error("Enter a title and a note.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) throw new Error("Choose a valid date.");
      await save("meta", { id: `journal:${id}`, date: d.date, title: d.title.trim(), body: d.body.trim(), mood: String(d.mood || "").trim(), tags: [], updatedAt: new Date().toISOString() });
    }, () => { location.hash = "#/journal"; })],
    ["Task", () => formSheet("Add task", [input("title", "Task"), h("input", { type: "date", name: "dueDate", className: "field", ariaLabel: "Due date", value: todayIso() })], createTask, () => { location.hash = "#/planning"; })]
  ]);
}

export function mountShell({ getRoute }) {
  const bubble = h("button", { type: "button", id: "ai-bubble", className: "ai-bubble", ariaLabel: "Open assistant", textContent: "AI" });
  bubble.onclick = () => openAssistant({ route: getRoute?.() });
  document.body.append(bubble);

  document.getElementById("open-command")?.addEventListener("click", openCommandCenter);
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

  on("*", (payload) => {
    if (String(payload.type || "").startsWith("notification.")) { refreshBadge(); return; }
    evaluateRules().then(refreshBadge).catch(() => {});
  });
  evaluateRules().then(refreshBadge).catch(() => {});
  setInterval(() => { evaluateRules().then(refreshBadge).catch(() => {}); }, 30000);
}

export { confirmAction };
