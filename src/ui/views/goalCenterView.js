import { h, view } from "./shared.js";
import { load, goalTotal, remaining } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";
import { present } from "../components/presentation.js";
import { goalSlides } from "./goalSlides.js";

export const goalCenterView = {
  id: "goals", label: "Goal Center", title: "Goal Center — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, h("p", { textContent: "Loading…" }));
    load().then((data) => {
      const cards = [];
      for (const g of data.savings_goals.filter((x) => x.currency === BASE_CURRENCY)) {
        const cur = goalTotal(data.savings_allocations, g.id);
        const pct = g.targetMinor ? Math.min(100, Number((cur * 100n) / BigInt(g.targetMinor))) : 0;
        const btn = h("button", { type: "button", className: "btn", textContent: "Open presentation", onclick: () =>
          present(g.name, goalSlides({ currency: BASE_CURRENCY, current: cur, target: BigInt(g.targetMinor || 0),
            currentLabel: g.kind === "emergency" ? "Emergency fund balance" : "Allocated to goal",
            entries: data.savings_allocations.filter((r) => r.goalId === g.id).map((r) => {
              const op = data.operations.find((o) => o.id === r.operationId);
              return op ? { date: op.occurredOn, amount: BigInt(r.amountMinor) } : null;
            }).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date)),
            actions: [] })) });
        cards.push(h("div", { className: "panel" },
          h("div", { className: "row" }, h("strong", { textContent: g.name }), h("span", { textContent: g.kind })),
          h("p", { textContent: `${formatAmount(cur, BASE_CURRENCY)}${g.targetMinor ? ` of ${formatAmount(g.targetMinor, BASE_CURRENCY)} (${pct}%)` : " saved"}` }),
          g.targetMinor ? h("progress", { max: 100, value: pct }) : h("span"), btn));
      }
      for (const d of data.debts.filter((x) => x.currency === BASE_CURRENCY)) {
        const left = remaining(data.debt_entries, d.id);
        cards.push(h("div", { className: "panel" },
          h("div", { className: "row" }, h("strong", { textContent: `Debt: ${d.name}` }), h("span", { textContent: d.direction === "payable" ? "I owe" : "Owed to me" })),
          h("p", { textContent: `${formatAmount(left, BASE_CURRENCY)} remaining` })));
      }
      body.replaceChildren(...(cards.length ? cards : [h("p", { textContent: "No EUR goals or debts yet. Add them in Finance." })]));
    }).catch((e) => body.replaceChildren(h("p", { textContent: `Storage error: ${e.message}` })));
    return view("Goal Center", body);
  }
};
