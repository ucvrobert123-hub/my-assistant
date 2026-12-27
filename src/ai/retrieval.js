import { buildContext, contextPrompt } from "./context.js";
import { listReminders } from "../reminders/reminders.js";
import { listTasks } from "../tasks/tasks.js";
import { all } from "../health/records.js";
import { loadJournalData, events } from "../journal/journal.js";
import { buildDailyPlan } from "../planning/daily.js";
import { load, monthly, remaining, goalTotal } from "../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../finance/money.js";
import { todayIso } from "../core/locale.js";

const take = (rows, n = 6) => rows.slice(0, n);

export async function retrieveContext({ route, query } = {}) {
  const base = await buildContext({ route });
  const q = String(query || "").trim().toLowerCase();
  const extra = [];
  if (!q) return { ...base, query: "", matches: extra };

  const [reminders, tasks, meta, journal, shopItems, plan, fin] = await Promise.all([
    listReminders(), listTasks(), all("meta"), loadJournalData(), all("shopping_items"), buildDailyPlan(), load()
  ]);
  const tokens = q.split(/[^a-z0-9]+/i).filter((token) => token.length > 2);
  const hit = (text) => {
    const value = String(text || "").toLowerCase();
    return value.includes(q) || tokens.some((token) => value.includes(token));
  };
  extra.push(...take(reminders.filter((r) => hit(`${r.title} ${r.description} ${r.category}`)).map((r) => `Reminder: ${r.title} (${r.date}${r.time ? ` ${r.time}` : ""})`)));
  extra.push(...take(tasks.filter((t) => hit(`${t.title} ${t.notes}`)).map((t) => `Task: ${t.title}${t.dueDate ? ` due ${t.dueDate}` : ""}`)));
  extra.push(...take(meta.filter((m) => m.id.startsWith("goal:") && hit(`${m.name} ${m.description}`)).map((g) => `Goal: ${g.name}${g.deadline ? ` deadline ${g.deadline}` : ""}`)));
  extra.push(...take(meta.filter((m) => m.id.startsWith("journal:") && hit(`${m.title} ${m.body}`)).map((j) => `Journal: ${j.title} (${j.date})`)));
  extra.push(...take(shopItems.filter((i) => hit(`${i.name} ${i.category}`)).map((i) => `Shopping: ${i.name}${i.purchased ? " purchased" : ""}`)));
  extra.push(...take(events(journal).filter((e) => hit(`${e.title} ${e.detail} ${e.domain}`)).map((e) => `${e.domain}: ${e.title} (${e.date})`)));
  extra.push(...take(fin.accounts.filter((a) => hit(`${a.name} ${a.currency}`)).map((a) => `Account: ${a.name} (${a.currency})`)));
  extra.push(...take(fin.debts.filter((d) => hit(d.name)).map((d) => `Debt: ${d.name} remaining ${formatAmount(remaining(fin.debt_entries, d.id), d.currency)}`)));
  extra.push(...take(fin.savings_goals.filter((g) => hit(g.name)).map((g) => `Savings: ${g.name} ${formatAmount(goalTotal(fin.savings_allocations, g.id), g.currency)}`)));
  extra.push(...take(fin.budgets.filter((b) => hit(`${b.period} ${fin.categories.find((c) => c.id === b.categoryId)?.name || ""}`)).map((b) => `Budget: ${fin.categories.find((c) => c.id === b.categoryId)?.name || "Category"} ${formatAmount(b.amountMinor, b.currency)}`)));
  if (/financ|money|expense|income|budget|debt|saving|balance|eur|spend/.test(q)) {
    const month = todayIso().slice(0, 7);
    if (fin.accounts.some((a) => a.currency === BASE_CURRENCY)) {
      const m = monthly(fin, month, BASE_CURRENCY);
      extra.push(`EUR this month: income ${formatAmount(m.income, BASE_CURRENCY)}, expenses ${formatAmount(m.expense, BASE_CURRENCY)}, net cash flow ${formatAmount(m.flow, BASE_CURRENCY)}`);
    }
  }
  if (/plan|today|priorit|week|review/.test(q)) extra.push(`Daily plan: ${plan.summary.join("; ")}`);
  return { ...base, query: q, matches: extra };
}

export function retrievalPrompt(ctx) {
  const lines = [contextPrompt(ctx)];
  if (ctx.query) lines.push(`User query focus: ${ctx.query}.`);
  if (ctx.matches?.length) lines.push(`Relevant local matches: ${ctx.matches.join("; ")}.`);
  else if (ctx.query) lines.push("No additional local records matched the query.");
  return lines.join("\n");
}
