import { h } from "./shared.js";
import { periodPicker } from "../components/period.js";
import { between } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";

const row = (label, value) => h("div", { className: "row" }, h("span", { textContent: label }), h("strong", { textContent: value }));

export function reportSection(data) {
  const body = h("div", { className: "stack" });
  const period = periodPicker(() => draw());
  const draw = () => {
    const parts = [];
    if (data.accounts.some((a) => a.currency === BASE_CURRENCY)) {
      const m = between(data, ...period.range(), BASE_CURRENCY);
      const rate = m.income > 0n ? `${((m.income - m.expense) * 100n) / m.income}%` : "No income";
      parts.push(row("Savings rate (EUR)", rate), row("Income (EUR)", formatAmount(m.income, BASE_CURRENCY)),
        row("Expenses (EUR)", formatAmount(m.expense, BASE_CURRENCY)), row("Cash flow (EUR)", formatAmount(m.flow, BASE_CURRENCY)));
      for (const [id, v] of m.byCategory) if (v) parts.push(row(`· ${data.categories.find((x) => x.id === id)?.name || "No category"}`, formatAmount(v, BASE_CURRENCY)));
    } else {
      parts.push(h("p", { textContent: "No EUR accounts yet." }));
    }
    body.replaceChildren(...parts);
  };
  draw();
  return [h("h2", { className: "section-heading", textContent: "Reports (EUR)" }), period.element, body];
}
