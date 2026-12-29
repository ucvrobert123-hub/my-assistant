import { h } from "./shared.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction, toast } from "../components/overlay.js";
import { all } from "../../health/records.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";
import { monthPlan, historyMonths, savePlanItem, archivePlanItem, saveEmergencyFund, saveWeekBudget, deleteWeekBudget, categorySpent, resolveEmergencyFund } from "../../finance/plan.js";
import { todayIso } from "../../core/locale.js";
import { weekStart, addDays, formatDay, formatMonth } from "../../progress/dates.js";

const button = (text, onclick, cls = "btn") => h("button", { type: "button", className: cls, textContent: text, onclick });
const money = (minor) => formatAmount(minor, BASE_CURRENCY);
const amountText = (minor) => {
  const value = BigInt(minor);
  return `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;
};

export function financePlanSection(data, refresh) {
  const host = h("div", { className: "stack", "data-finance-plan": "1" });
  const today = todayIso();
  const month = today.slice(0, 7);

  const draw = async () => {
    const meta = await all("meta");
    const picture = monthPlan({ ...data, meta }, month, today);
    const week = weekStart(today);
    const weekEnd = addDays(week, 6);
    const weeks = meta.filter((row) => row.id.startsWith("plan:week:") && row.weekStart === week);
    const goals = (data.savings_goals || []).filter((g) => !g.archived && g.currency === BASE_CURRENCY);
    const cats = (data.categories || []).filter((c) => !c.archived && (!c.kind || c.kind === "expense"));

    const planFields = (kind, item) => {
      const title = input("title", "Name");
      const amount = input("amount", "Amount in EUR", "decimal");
      const cadence = select("cadence", "How often", [["monthly", "Monthly"], ["weekly", "Weekly"]]);
      const categoryId = kind === "bill" ? select("categoryId", "Category, optional", [["", "No category"], ...cats.map((c) => [c.id, c.name])]) : null;
      if (item) {
        title.value = item.title || "";
        amount.value = amountText(item.amountMinor);
        cadence.value = item.cadence || "monthly";
        if (categoryId) categoryId.value = item.categoryId || "";
      }
      return [title, amount, cadence, categoryId].filter(Boolean);
    };
    const addItem = (kind) => formSheet(kind === "income" ? "Planned income" : "Planned bill", planFields(kind), async (_, values) => savePlanItem(kind, "", values), refresh);
    const editItem = (item) => formSheet(item.kind === "income" ? "Edit planned income" : "Edit planned bill", planFields(item.kind, item), async (_, values) => savePlanItem(item.kind, item.id, values, item), refresh);

    host.replaceChildren(
      h("p", { className: "kpi-sub", textContent: "Plans are estimates. They are not income or spending until you record them in Money. Real transactions stay the record of what happened." }),
      h("div", { className: "stat-grid" },
        stat("Recorded income", money(picture.actual.income), "From Money this month"),
        stat("Recorded spending", money(picture.actual.expense), "From Money this month"),
        stat("Planned income", money(picture.plannedIncome), "Estimate, not yet received"),
        stat("Planned bills", money(picture.plannedBills), "Estimate, not yet paid"),
        stat("Estimate at month end", money(picture.estimateEnd), "Recorded net, plus planned income, minus planned bills")
      ),
      h("p", { className: "kpi-sub", textContent: "This estimate adds the plans to what Money already recorded. If a planned amount is already recorded as real income or spending, the estimate counts it twice. Plans are never posted as transactions." }),
      h("div", { className: "inline" }, button("Add planned income", () => addItem("income")), button("Add planned bill", () => addItem("bill"))),
      ...picture.incomes.map((item) => row(item, () => editItem(item), () => archivePlanItem(item.id, item).then(refresh))),
      ...picture.bills.map((item) => row(item, () => editItem(item), () => archivePlanItem(item.id, item).then(refresh))),
      h("h3", { className: "section-heading", textContent: "Weekly budgets" }),
      h("p", { className: "kpi-sub", textContent: `Week of ${formatDay(week)}. A weekly budget does not replace the monthly category budget.` }),
      button("Add weekly budget", () => formSheet("Weekly budget", [
        select("categoryId", "Category", cats.map((c) => [c.id, c.name])),
        input("amount", "Amount in EUR", "decimal")
      ], async (_, values) => saveWeekBudget("", { ...values, weekStart: week }), refresh)),
      ...weeks.map((budget) => {
        const used = categorySpent({ ...data, meta }, budget.categoryId, week, weekEnd);
        const name = cats.find((c) => c.id === budget.categoryId)?.name || "Category";
        const over = used > BigInt(budget.amountMinor);
        return h("div", { className: "row" },
          h("span", { className: over ? "warning" : "kpi-sub", textContent: `${name}: ${money(used)} of ${money(budget.amountMinor)}${over ? ". Over this week's budget." : ""}` }),
          button("Remove", async () => {
            if (!(await confirmAction("Remove weekly budget", "This weekly budget is removed. Monthly budgets and Money records stay.", "Remove"))) return;
            await deleteWeekBudget(budget.id, budget);
            await refresh();
          }));
      }),
      h("h3", { className: "section-heading", textContent: "Emergency fund" }),
      goals.length
        ? (() => {
            const pick = select("goalId", "Savings goal", goals.map((g) => [g.id, g.name]));
            const linked = resolveEmergencyFund({ ...data, meta });
            if (linked) pick.value = linked.id;
            return h("div", { className: "stack-xs" },
              pick,
              button("Use as emergency fund", () => saveEmergencyFund(pick.value, meta.find((row) => row.id === "plan:emergency") || { id: "plan:emergency", updatedAt: "" }).then(() => { toast("Emergency fund linked."); return refresh(); })),
              picture.emergency ? h("p", { className: "kpi-sub", textContent: `${picture.emergency.goal.name}: ${money(picture.emergency.saved)} of ${money(picture.emergency.target)}` }) : h("p", { className: "kpi-sub", textContent: "No emergency fund linked yet. The savings goal itself stays in Money." })
            );
          })()
        : h("p", { className: "kpi-sub", textContent: "Create a savings goal first. The emergency fund uses that goal; it does not copy the money." }),
      h("h3", { className: "section-heading", textContent: "Debts still open" }),
      ...(picture.debts.length ? picture.debts.map((debt) => h("p", { className: "kpi-sub", textContent: `${debt.name}: ${formatAmount(debt.remaining, debt.currency)} remaining` })) : [h("p", { className: "kpi-sub", textContent: "No open debts." })]),
      h("h3", { className: "section-heading", textContent: "Budgets over the limit" }),
      ...(picture.overspent.length ? picture.overspent.map((item) => h("p", { className: "warning", textContent: `${cats.find((c) => c.id === item.budget.categoryId)?.name || "Category"}: ${money(item.used)} spent of ${money(item.budget.amountMinor)}` })) : [h("p", { className: "kpi-sub", textContent: "No monthly budget is over its limit." })]),
      h("h3", { className: "section-heading", textContent: "Recent months" }),
      h("p", { className: "kpi-sub", textContent: "Recorded income and spending are from Money for each month. Planned figures are today's current plan, not a saved plan from that earlier month." }),
      ...historyMonths(today, 6).map((key) => {
        const past = monthPlan({ ...data, meta }, key, today);
        return h("p", { className: "kpi-sub", textContent: `${formatMonth(`${key}-01`)}: recorded in ${money(past.actual.income)}, out ${money(past.actual.expense)}; current plan in ${money(past.plannedIncome)}, bills ${money(past.plannedBills)}` });
      })
    );
  };

  const stat = (label, value, note) => h("div", { className: "stat-card" },
    h("span", { className: "kpi-sub", textContent: label }),
    h("strong", { className: "kpi-value", textContent: value }),
    h("span", { className: "kpi-sub", textContent: note }));

  const row = (item, onEdit, onArchive) => h("div", { className: "row", "data-search-record": `plan:${item.id}` },
    h("span", { textContent: `${item.title}: ${money(item.amountMinor)} ${item.cadence}` }),
    h("div", { className: "inline" },
      button("Edit", onEdit),
      button("Archive", async () => {
        if (!(await confirmAction("Archive plan item", "The estimate leaves the plan. Money records are not changed.", "Archive"))) return;
        await onArchive();
      })));

  draw().catch((e) => host.replaceChildren(h("p", { className: "warning", textContent: e.message })));
  return host;
}
