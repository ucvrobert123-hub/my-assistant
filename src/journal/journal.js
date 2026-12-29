import { run } from "../core/db/client.js";
import { formatAmount } from "../finance/money.js";
import { occurrences } from "../calendar/events.js";
import { readableReminder } from "../reminders/reminders.js";

const NAMES = ["operations", "ledger_transactions", "debt_entries", "savings_allocations", "shopping_checkouts", "savings_goals", "meal_logs", "workout_sessions", "meta", "reminders", "tasks", "shopping_items", "journal_entries", "milestones"];
const local = (iso) => new Date(iso).toLocaleDateString("en-CA");

export const loadJournalData = () => run(NAMES, "readonly", (tx, done) => {
  const data = {};
  let left = NAMES.length;
  for (const n of NAMES) {
    tx.objectStore(n).getAll().onsuccess = (e) => {
      data[n] = e.target.result;
      if (--left === 0) done(data);
    };
  }
});

export function events(data, range) {
  const shopping = new Set(data.shopping_checkouts.map((c) => c.id));
  const reversed = new Set(data.operations.map((o) => o.reversesOperationId));
  const byOperation = (list) => {
    const map = new Map();
    for (const r of list) {
      const rows = map.get(r.operationId);
      if (rows) rows.push(r); else map.set(r.operationId, [r]);
    }
    return map;
  };
  const sources = [data.ledger_transactions, data.savings_allocations, data.debt_entries].map(byOperation);
  const amount = (op) => {
    const rows = sources.map((map) => map.get(op.id) || []).find((r) => r.length) || [];
    return rows.map((r) => formatAmount(r.amountMinor ?? r.deltaMinor, r.currency)).join(" → ");
  };
  const out = data.operations.map((op) => ({
    id: op.id, date: op.occurredOn, time: op.createdAt, domain: shopping.has(op.id) ? "Shopping" : "Finance",
    title: `${op.type.replaceAll("_", " ")}${reversed.has(op.id) ? " (reversed)" : ""}`, detail: [op.description, amount(op)].filter(Boolean).join(", ")
  }));
  for (const g of data.savings_goals) out.push({ id: g.id, date: local(g.createdAt), time: g.createdAt, domain: "Goals", title: "Savings goal created", detail: g.name });
  for (const g of data.meta.filter((x) => x.id.startsWith("goal:"))) out.push({ id: g.id, date: (g.createdAt || g.updatedAt || "").slice(0, 10) || local(new Date().toISOString()), time: g.updatedAt || g.createdAt || "", domain: "Goals", title: g.status === "completed" ? `Goal completed: ${g.name}` : `Personal goal: ${g.name}`, detail: [g.category, g.deadline && `Deadline ${g.deadline}`, g.description].filter(Boolean).join(" · ") });
  for (const m of data.meal_logs) out.push({ id: m.id, date: m.date, time: "", domain: "Food", title: m.meal, detail: `${m.name}, ${m.quantity / 100} g` });
  for (const w of data.meta.filter((x) => x.id.startsWith("weight:"))) out.push({ id: w.id, date: w.date, time: "", domain: "Health", title: "Weight recorded", detail: `${w.kg} kg` });
  for (const j of data.meta.filter((x) => x.id.startsWith("journal:"))) out.push({ id: j.id, date: j.date, time: j.updatedAt || "", domain: "Journal", title: j.title, detail: j.body });
  for (const j of data.journal_entries || []) out.push({ id: j.id, date: j.eventDate, time: j.createdAt || "", domain: "Journal", title: j.title, detail: j.description || "" });
  for (const m of (data.milestones || []).filter((x) => x.status === "completed" && x.completedDate)) out.push({ id: m.id, date: m.completedDate, time: m.updatedAt || "", domain: "Milestones", title: `Milestone reached: ${m.title}`, detail: m.description || "" });
  for (const s of data.workout_sessions.filter((x) => x.status === "completed")) out.push({ id: s.id, date: s.date, time: s.finishedAt, domain: "Workouts", title: "Workout completed", detail: `${s.name}, ${s.sets.length} sets` });
  for (const raw of data.reminders || []) {
    const r = readableReminder(raw);
    out.push({ id: r.id, date: r.date || "", time: r.time || "", domain: "Reminders", title: r.completed ? `Completed: ${r.title}` : r.title, detail: [r.category, r.recurrence && r.recurrence !== "none" ? `Repeats ${r.recurrence}` : "", r.description].filter(Boolean).join(" · ") });
  }
  for (const t of data.tasks || []) out.push({ id: t.id, date: t.dueDate || t.createdAt.slice(0, 10), time: t.updatedAt || "", domain: "Planning", title: t.completed ? `Done: ${t.title}` : t.title, detail: [t.priority === "high" ? "High priority" : "", t.notes].filter(Boolean).join(" · ") });
  for (const i of (data.shopping_items || []).filter((x) => x.purchased)) out.push({ id: `shop:${i.id}`, date: (i.updatedAt || i.createdAt || "").slice(0, 10) || local(new Date().toISOString()), time: "", domain: "Shopping", title: `Purchased: ${i.name}`, detail: [i.quantity, i.unit, i.category].filter(Boolean).join(" ") });
  const personal = (data.meta || []).filter((row) => String(row.id).startsWith("event:") && !row.cancelled);
  const seen = new Set();
  for (const event of personal) {
    const dates = range?.from && range?.to
      ? occurrences(event, range.from, range.to)
      : (event.date ? [event.date] : []);
    for (const date of dates) {
      const id = `${event.id}@${date}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({
        id, date, time: event.start || "", domain: "Events", title: event.title,
        detail: [event.kind && event.kind !== "personal" ? event.kind : "", event.start, event.notes].filter(Boolean).join(" · ")
      });
    }
  }
  return out.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || String(b.time || "").localeCompare(String(a.time || "")));
}
