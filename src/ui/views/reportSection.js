import { h } from "./shared.js";
import { periodPicker } from "../components/period.js";
import { between } from "../../finance/service.js";
import { formatAmount } from "../../finance/money.js";

const row = (label, value) => h("div", { className: "row" }, h("span", { textContent: label }), h("strong", { textContent: value }));

export function reportSection(data) {
  const body = h("div", { className: "stack" });
  const period = periodPicker(() => draw());
  const draw = () => {
    const parts = [];
    for (const c of ["EUR", "RON"]) {
      if (!data.accounts.some((a) => a.currency === c)) continue;
      const m = between(data, ...period.range(), c);
      const rate = m.income > 0n ? `${((m.income - m.expense) * 100n) / m.income}%` : "No income";
      parts.push(row(`Not spent (${c})`, rate), row(`Income (${c})`, formatAmount(m.income, c)), row(`Expenses (${c})`, formatAmount(m.expense, c)), row(`Cash flow (${c})`, formatAmount(m.flow, c)));
      for (const [id, v] of m.byCategory) if (v) parts.push(row(`· ${data.categories.find((x) => x.id === id)?.name || "No category"}`, formatAmount(v, c)));
    }
    body.replaceChildren(...parts);
  };
  draw();
  return [h("h2", { className: "section-heading", textContent: "Reports" }), period.element, body];
}
