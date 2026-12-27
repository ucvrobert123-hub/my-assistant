import { loadJournalData, events } from "../journal/journal.js";
import { listReminders, createReminder } from "../reminders/reminders.js";
import { listTasks } from "../tasks/tasks.js";
import { all } from "../health/records.js";
import { formSheet, input, select } from "../ui/components/forms.js";
import { createList } from "../shopping/lists.js";
import { focusShoppingList } from "../ui/views/shoppingView.js";
import { load, post } from "../finance/service.js";
import { todayIso } from "../core/locale.js";
import { savePersonalGoal } from "../goals/personal.js";
import { h } from "../ui/views/shared.js";

async function createExpense() {
  const data = await load();
  const accounts = data.accounts.filter((a) => a.currency === "EUR" && !a.archived);
  if (!accounts.length) { location.hash = "#/finance"; return; }
  formSheet("Record expense", [
    select("accountId", "Account", accounts.map((a) => [a.id, a.name])),
    input("amount", "Amount in EUR", "decimal"),
    input("description", "Note, optional")
  ], (id, d) => post(id, { ...d, type: "expense" }), () => { location.hash = "#/finance"; });
}

function createReminderForm() {
  formSheet("Add reminder", [
    input("title", "Title"),
    h("input", { type: "date", name: "date", className: "field", ariaLabel: "Date", value: todayIso() }),
    h("input", { type: "time", name: "time", className: "field", ariaLabel: "Time" })
  ], createReminder, () => { location.hash = "#/reminders"; });
}

export const COMMANDS = [
  { id: "nav.dashboard", label: "Open Dashboard", keywords: "dashboard home", run: () => { location.hash = "#/dashboard"; } },
  { id: "nav.finance", label: "Open financial overview", keywords: "finance money debts expenses", run: () => { location.hash = "#/finance"; } },
  { id: "nav.health", label: "Open Health", keywords: "health weight nutrition", run: () => { location.hash = "#/health"; } },
  { id: "nav.goals", label: "Open active goals", keywords: "goals", run: () => { location.hash = "#/goals"; } },
  { id: "nav.shopping", label: "Open Shopping", keywords: "shopping groceries list", run: () => { location.hash = "#/shopping"; } },
  { id: "nav.reminders", label: "Open reminders", keywords: "reminders", run: () => { location.hash = "#/reminders"; } },
  { id: "nav.planning", label: "Open daily planning", keywords: "tasks planning today", run: () => { location.hash = "#/planning"; } },
  { id: "nav.review", label: "Open weekly review", keywords: "weekly review", run: () => { location.hash = "#/review"; } },
  { id: "nav.calendar", label: "Open calendar", keywords: "calendar", run: () => { location.hash = "#/calendar"; } },
  { id: "nav.journal", label: "Open timeline and journal", keywords: "journal timeline", run: () => { location.hash = "#/journal"; } },
  { id: "nav.settings", label: "Open settings", keywords: "settings backup", run: () => { location.hash = "#/settings"; } },
  { id: "create.expense", label: "Create expense", keywords: "create expense spent", run: createExpense },
  { id: "create.reminder", label: "Add a reminder", keywords: "add reminder", run: createReminderForm },
  { id: "create.goal", label: "Add a personal goal", keywords: "create goal", run: () => formSheet("Add personal goal", [
    input("name", "Title"), input("description", "Description, optional"),
    select("category", "Category", [["personal", "Personal"], ["financial", "Financial"], ["health", "Health"]]),
    h("input", { type: "date", name: "deadline", className: "field", ariaLabel: "Deadline, optional" })
  ], savePersonalGoal, () => { location.hash = "#/goals"; }) },
  { id: "create.list", label: "Create shopping list", keywords: "create shopping list", run: () => formSheet("New shopping list", [input("name", "List name")], async (id, data) => { await createList(id, data); focusShoppingList(id); }, () => { location.hash = "#/shopping"; }) },
  { id: "show.weight", label: "Show my weight history", keywords: "weight history", run: () => { location.hash = "#/health"; } },
  { id: "open.assistant", label: "Launch assistant", keywords: "assistant ai chat", run: () => document.getElementById("ai-bubble")?.click() }
];

const DOMAIN_HREF = {
  Finance: "#/finance", Shopping: "#/shopping", Journal: "#/journal", Goals: "#/goals",
  Health: "#/health", Food: "#/health", Workouts: "#/health", Reminders: "#/reminders", Planning: "#/planning"
};

export async function searchCommands(query) {
  const q = String(query || "").trim().toLowerCase();
  const commands = COMMANDS.filter((c) => !q || `${c.label} ${c.keywords}`.toLowerCase().includes(q)).map((c) => ({ kind: "command", ...c }));
  if (!q) return commands;
  const [journal, reminders, tasks, meta] = await Promise.all([loadJournalData(), listReminders(), listTasks(), all("meta")]);
  const hits = [
    ...events(journal).filter((e) => `${e.title} ${e.detail}`.toLowerCase().includes(q)).slice(0, 8).map((e) => ({ kind: "record", id: e.id, label: `${e.domain}: ${e.title}`, run: () => { location.hash = DOMAIN_HREF[e.domain] || "#/journal"; } })),
    ...reminders.filter((r) => r.title.toLowerCase().includes(q)).slice(0, 5).map((r) => ({ kind: "record", id: r.id, label: `Reminder: ${r.title}`, run: () => { location.hash = "#/reminders"; } })),
    ...tasks.filter((t) => t.title.toLowerCase().includes(q)).slice(0, 5).map((t) => ({ kind: "record", id: t.id, label: `Task: ${t.title}`, run: () => { location.hash = "#/planning"; } })),
    ...meta.filter((m) => m.id.startsWith("goal:") && m.name.toLowerCase().includes(q)).slice(0, 5).map((g) => ({ kind: "record", id: g.id, label: `Goal: ${g.name}`, run: () => { location.hash = "#/goals"; } }))
  ];
  return [...commands, ...hits];
}

export function matchSpokenCommand(text) {
  const q = String(text || "").trim().toLowerCase();
  if (!q) return null;
  if (/create (an )?expense|i spent/.test(q)) return COMMANDS.find((c) => c.id === "create.expense");
  if (/open my debts|show debts/.test(q)) return COMMANDS.find((c) => c.id === "nav.finance");
  if (/add a reminder|remind me/.test(q)) return COMMANDS.find((c) => c.id === "create.reminder");
  if (/create shopping list/.test(q)) return COMMANDS.find((c) => c.id === "create.list");
  if (/weight history/.test(q)) return COMMANDS.find((c) => c.id === "show.weight");
  if (/weekly review/.test(q)) return COMMANDS.find((c) => c.id === "nav.review");
  return COMMANDS.find((c) => q.includes(c.label.toLowerCase()) || c.keywords.split(" ").some((k) => q === k));
}
