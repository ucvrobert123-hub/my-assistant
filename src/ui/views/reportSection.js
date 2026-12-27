import { h } from "./shared.js";
import { periodPicker } from "../components/period.js";
import { between } from "../../finance/service.js";
import { formatAmount, CURRENCIES } from "../../finance/money.js";

const row = (label, value) => h("div", { className: "row" }, h("span", { textContent: label }), h("strong", { textContent: value }));

export function reportSection(data) {
  const body = h("div", { className: "stack" });
  const period = periodPicker(() => draw());
  const draw = () => {
    const parts = [];
    for (const [currency] of CURRENCIES) {
      if (!data.accounts.some((a) => a.currency === currency)) continue;
      const m = between(data, ...period.range(), currency);
      const rate = m.income > 0n ? `${((m.income - m.expense) * 100n) / m.income}%` : "No income";
      parts.push(h("h3", { className: "panel__title", textContent: currency }),
        row(`Savings rate (${currency})`, rate), row(`Income (${currency})`, formatAmount(m.income, currency)),
        row(`Expenses (${currency})`, formatAmount(m.expense, currency)), row(`Cash flow (${currency})`, formatAmount(m.flow, currency)));
      for (const [id, v] of m.byCategory) if (v) parts.push(row(`· ${data.categories.find((x) => x.id === id)?.name || "No category"}`, formatAmount(v, currency)));
    }
    if (!parts.length) parts.push(h("p", { textContent: "No EUR or RON accounts yet." }));
    body.replaceChildren(...parts);
  };
  draw();
  return [h("h2", { className: "section-heading", textContent: "Reports" }), period.element, body];
}
