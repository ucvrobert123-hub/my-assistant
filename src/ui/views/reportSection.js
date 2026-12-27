import { h } from "./shared.js";
import { monthly } from "../../finance/service.js";
import { formatAmount } from "../../finance/money.js";

const row = (label, value) => h("div", { className: "row" }, h("span", { textContent: label }), h("strong", { textContent: value }));

export function reportSection(data) {
  const picker = h("input", { type: "month", className: "field", ariaLabel: "Report month", value: new Date().toLocaleDateString("en-CA").slice(0, 7) });
  const body = h("div", { className: "stack" });
  const draw = () => {
    const parts = [];
    for (const c of ["EUR", "RON"]) {
      if (!data.accounts.some((a) => a.currency === c)) continue;
      const m = monthly(data, picker.value, c);
      parts.push(row(`Income (${c})`, formatAmount(m.income, c)), row(`Expenses (${c})`, formatAmount(m.expense, c)), row(`Cash flow (${c})`, formatAmount(m.flow, c)));
      for (const [id, v] of m.byCategory) if (v) parts.push(row(`· ${data.categories.find((x) => x.id === id)?.name || "No category"}`, formatAmount(v, c)));
    }
    body.replaceChildren(...parts);
  };
  picker.onchange = draw;
  draw();
  return [h("h2", { className: "section-heading", textContent: "Reports" }), picker, body];
}
