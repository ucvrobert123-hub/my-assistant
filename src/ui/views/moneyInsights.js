import { h } from "./shared.js";
import { monthInsights, changeSentence } from "../../finance/insights.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";
import { formatMonth } from "../../progress/dates.js";

const pct = (part, whole) => (whole > 0n ? Number((part * 1000n) / whole) / 10 : 0);
const width = (part, whole) => `width:${Math.max(part > 0n ? 2 : 0, Math.min(100, pct(part, whole)))}%`;

/** Where the money went this month, how it compares, and where it is heading. Every figure is EUR. */
export function insightsPanel(data, today) {
  const insight = monthInsights(data, today);
  const top = insight.categories;
  const maxMonth = insight.trend.reduce((m, r) => (r.expense > m ? r.expense : m), 0n);
  const label = formatMonth(today);
  const hasHistory = insight.trend.some((r) => r.expense > 0n || r.income > 0n);
  return h("section", { className: "panel money-insights", "aria-label": "Spending insights", "data-space": "money" },
    h("div", { className: "panel__head" },
      h("h2", { className: "panel__title", textContent: `Spending in ${label}` }),
      h("span", { className: "kpi-sub", textContent: `Day ${insight.day} of ${insight.length}, through today` })),
    h("div", { className: "insight-top" },
      h("div", { className: "stack-xs" },
        h("strong", { className: "kpi-value", textContent: formatAmount(insight.spent, BASE_CURRENCY) }),
        h("p", { className: "kpi-sub", textContent: changeSentence(insight) })),
      insight.projection
        ? h("div", { className: "stack-xs insight-estimate" },
          h("span", { className: "chip", textContent: "Estimate" }),
          h("strong", { textContent: `About ${formatAmount(insight.projection.value, BASE_CURRENCY)} by month end` }),
          h("span", { className: "kpi-sub", textContent: `If spending continues at this month’s daily average (${insight.projection.basis}). Not a forecast of bills.` }))
        : h("p", { className: "kpi-sub insight-estimate", textContent: insight.day < 7 ? "A month-end estimate appears from the 7th day of the month." : "No month-end estimate: nothing spent yet this month." })),
    top.length ? h("div", { className: "stack-xs" },
      h("p", { className: "section-heading", textContent: "By category" }),
      h("div", { className: "bars" }, ...top.map((c) => h("div", { className: "bar" },
        h("span", { className: "bar__label", textContent: c.name }),
        h("span", { className: "bar__value", textContent: `${formatAmount(c.amount, BASE_CURRENCY)} · ${Math.round(c.share * 100)}%` }),
        h("span", { className: "bar__track" }, h("span", { className: `bar__fill${c.id ? "" : " bar__fill--muted"}`, style: width(c.amount, insight.spent) })))))) : null,
    insight.budgets.length ? h("div", { className: "stack-xs" },
      h("p", { className: "section-heading", textContent: "Budgets" }),
      h("div", { className: "bars" }, ...insight.budgets.map((b) => h("div", { className: "bar" },
        h("span", { className: "bar__label", textContent: b.name }),
        h("span", { className: `bar__value${b.share >= 1 ? " amount--out" : ""}`, textContent: `${b.spentText} of ${b.limitText}` }),
        h("span", { className: "bar__track" }, h("span", { className: "bar__fill", style: `width:${Math.min(100, Math.round(b.share * 100))}%;${b.share >= 1 ? "background:var(--color-danger)" : b.share >= 0.8 ? "background:var(--color-warning)" : ""}` })))))) : null,
    hasHistory ? h("div", { className: "stack-xs" },
      h("p", { className: "section-heading", textContent: "Spending, last 6 months" }),
      h("div", { className: "columns", role: "img", ariaLabel: insight.trend.map((r) => `${formatMonth(`${r.month}-01`)}: ${formatAmount(r.expense, BASE_CURRENCY)}`).join("; ") },
        ...insight.trend.map((r, i) => h("div", { className: `column${i === insight.trend.length - 1 ? " is-current" : ""}` },
          h("span", { className: "column__value", textContent: formatAmount(r.expense, BASE_CURRENCY).replace(/\.\d\d$/, "") }),
          h("span", { className: "column__bar", style: `height:${maxMonth > 0n ? Math.max(2, Math.round(pct(r.expense, maxMonth))) : 2}%` }),
          h("span", { className: "column__label", textContent: formatMonth(`${r.month}-01`).slice(0, 3) })))),
      h("p", { className: "kpi-sub", textContent: "The current month is still in progress. Transfers, opening balances and historical lei records are not included." })) : null);
}
