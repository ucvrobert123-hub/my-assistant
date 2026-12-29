import { h, view } from "./shared.js";
import { svgIcon } from "../components/kit_signature.js";
import { run } from "../../core/db/client.js";
import { bindLive } from "../../core/live.js";
import { todayIso } from "../../core/locale.js";
import { todayOverview } from "../../progress/consistency.js";
import { fromLegacy, isLegacyJournal } from "../../progress/journal.js";
import { weekStart, formatDay } from "../../progress/dates.js";
import { resolvedTheme, setThemePreference } from "../../core/theme.js";
import { openShortcutHelp } from "../shortcuts.js";

const SECTIONS = [
  ["Progress", [
    ["progress", "Journal", "journal", "progress"],
    ["habits", "Habits", "habits", "progress"],
    ["milestones", "Milestones", "milestones", "progress"],
    ["goals", "Goals", "goals", "progress"]
  ]],
  ["Reflect", [
    ["review", "Weekly Review", "review", "progress"],
    ["reality", "Reality Check", "reality", "progress"],
    ["journal", "Life Timeline", "timeline", "progress"],
    ["calendar", "Calendar", "calendar", "progress"],
    ["analytics", "Life Analytics", "review", "progress"]
  ]],
  ["Lists", [
    ["reminders", "Reminders", "reminders", "plan"],
    ["shopping", "Shopping", "shopping", "plan"]
  ]],
  ["System", [
    ["settings", "Settings & Backup", "settings", "system"]
  ]]
];

function readStatus(today) {
  const from = weekStart(today);
  return run(["journal_entries", "habits", "habit_completions", "milestones", "meta", "reminders", "shopping_items"], "readonly", (tx, done) => {
    const out = {};
    const names = ["journal_entries", "habits", "milestones", "meta", "reminders", "shopping_items"];
    let left = names.length + 1;
    const finish = () => { if (--left === 0) done(out); };
    for (const name of names) tx.objectStore(name).getAll().onsuccess = (e) => { out[name] = e.target.result || []; finish(); };
    tx.objectStore("habit_completions").index("by_date").getAll(IDBKeyRange.bound(from, today)).onsuccess = (e) => { out.habit_completions = e.target.result || []; finish(); };
  });
}

function statusLines(data, today) {
  const month = today.slice(0, 7);
  const habits = todayOverview(data.habits.filter((x) => x.status === "active"), data.habit_completions, today);
  const goals = data.meta.filter((m) => m.id.startsWith("goal:") && m.status !== "completed");
  const backup = data.meta.find((m) => m.id === "backup:last");
  const dueReminders = data.reminders.filter((r) => !r.completed && r.date <= today).length;
  const shopping = data.shopping_items.filter((i) => !i.purchased && !i.linkedTransactionId).length;
  const journalMonth = [...data.journal_entries, ...data.meta.filter(isLegacyJournal).map(fromLegacy)]
    .filter((e) => String(e.eventDate).startsWith(month)).length;
  const activeMilestones = data.milestones.filter((m) => m.status === "in_progress" || m.status === "planned").length;
  return {
    progress: `${journalMonth} entr${journalMonth === 1 ? "y" : "ies"} this month`,
    habits: habits.dueToday.length ? `${habits.dueToday.filter((d) => d.done).length} of ${habits.dueToday.length} done today` : `${habits.active} active`,
    milestones: `${activeMilestones} in progress or planned`,
    goals: `${goals.length} active`,
    review: "This week in slides",
    reality: "What your records show",
    journal: "Everything, by date",
    calendar: "Events and days with records",
    analytics: "Counts from stored records",
    reminders: dueReminders ? `${dueReminders} due or overdue` : "Nothing due",
    shopping: shopping ? `${shopping} item${shopping === 1 ? "" : "s"} to buy` : "Lists are clear",
    settings: backup?.exportedAt ? `Last backup ${formatDay(backup.exportedAt.slice(0, 10))}` : "No backup yet"
  };
}

export const moreView = {
  id: "more", label: "More", title: "More — My Assistant",
  render() {
    const body = h("div", { className: "stack" });
    const draw = async () => {
      const today = todayIso();
      let lines = {};
      try { lines = statusLines(await readStatus(today), today); } catch { lines = {}; }
      body.replaceChildren(...SECTIONS.map(([title, items]) => h("section", { className: "hub-section", "aria-label": title },
        h("h2", { className: "section-heading", textContent: title }),
        h("div", { className: "hub-grid" }, ...items.map(([id, label, icon, space]) => h("a", { className: "hub-tile", href: `#/${id}`, "data-space": space },
          h("span", { className: "hub-tile__icon" }, svgIcon(icon)),
          h("span", { className: "hub-tile__title", textContent: label }),
          h("span", { className: "hub-tile__meta", textContent: lines[id] || "" })))))),
      h("section", { className: "hub-section", "aria-label": "Appearance and keys" },
        h("h2", { className: "section-heading", textContent: "Appearance and keys" }),
        h("div", { className: "inline" },
          h("button", { type: "button", className: "btn", textContent: resolvedTheme() === "dark" ? "Use light mode" : "Use dark mode", onclick: () => { setThemePreference(resolvedTheme() === "dark" ? "light" : "dark"); draw(); dispatchEvent(new Event("my-assistant:theme")); } }),
          h("button", { type: "button", className: "btn", textContent: "Keyboard shortcuts", onclick: openShortcutHelp }))));
    };
    draw();
    bindLive(body, draw);
    return view("More", body);
  }
};
