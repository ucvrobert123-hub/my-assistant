import { h } from "./shared.js";
import { present } from "../components/presentation.js";
import { goalSlides } from "./goalSlides.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction, toast } from "../components/overlay.js";
import { openDebt, changeDebt, reverse, remaining } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";

export function debtSection({ debts, debt_entries: entries, operations, accounts }, refresh) {
  const button = (text, onclick) => h("button", { type: "button", className: "btn", textContent: text, onclick });
  const reversed = new Set(operations.map((o) => o.reversesOperationId));
  const add = button("Add debt (EUR)", () => formSheet("Add debt (EUR)",
    [input("name", "Person or debt name"), select("direction", "Direction", [["payable", "I owe"], ["receivable", "Owed to me"]]),
      input("amount", "Amount (EUR)", "decimal")], openDebt, refresh));

  const visibleDebts = debts.filter((d) => d.currency === BASE_CURRENCY);
  const legacyDebts = debts.filter((d) => d.currency !== BASE_CURRENCY);

  const cards = visibleDebts.map((debt) => {
    const money = (v) => formatAmount(v, debt.currency);
    const left = remaining(entries, debt.id);
    const owed = entries.filter((e) => e.debtId === debt.id && e.deltaMinor > 0 && !reversed.has(e.operationId) && operations.find((o) => o.id === e.operationId)?.type !== "reversal")
      .reduce((s, e) => s + BigInt(e.deltaMinor), 0n);
    const paid = owed > left ? owed - left : 0n;
    const usable = accounts.filter((a) => a.currency === debt.currency).map((a) => [a.id, a.name]);
    const actions = [button("Adjust debt", () => formSheet("Adjust debt",
      [input("amount", "Change (+ or -)"), input("reason", "Reason")], (id, d) => changeDebt(id, { ...d, debtId: debt.id }), refresh))];
    if (left > 0n && usable.length) actions.unshift(button("Record repayment", () => formSheet("Record repayment",
      [select("accountId", "Account", usable), input("amount", "Amount (EUR)", "decimal")], (id, d) => changeDebt(id, { ...d, debtId: debt.id }), refresh)));

    const history = entries.filter((e) => e.debtId === debt.id).map((e) => ({ e, op: operations.find((o) => o.id === e.operationId) }))
      .filter((x) => x.op)
      .sort((a, b) => b.op.createdAt.localeCompare(a.op.createdAt)).map(({ e, op }) => {
        const row = h("div", { className: "row" }, h("span", { textContent: `${op.occurredOn}, ${op.type.replaceAll("_", " ")}${reversed.has(op.id) ? " (reversed)" : ""}` }),
          h("span", { textContent: money(e.deltaMinor) }));
        if (!["opening_debt", "reversal"].includes(op.type) && !reversed.has(op.id)) row.append(button("Reverse", async () => {
          if (!(await confirmAction("Reverse entry", "Debt and any cash movement are reversed together.", "Reverse"))) return;
          try { await reverse(op.id); toast("Entry reversed."); await refresh(); }
          catch (err) { toast(err.message, "error"); }
        }));
        return row;
      });

    actions.unshift(button("Open presentation", () => present(debt.name, goalSlides({ currency: debt.currency, current: paid, target: owed || 1n,
      currentLabel: `Settled so far. ${money(left)} still ${debt.direction === "payable" ? "to pay" : "to receive"}.`,
      entries: entries.filter((e) => e.debtId === debt.id).map((e) => ({ e, op: operations.find((o) => o.id === e.operationId) }))
        .filter(({ e, op }) => op && (op.type === "debt_payment" || op.type === "debt_receipt" || (op.type === "reversal" && e.deltaMinor > 0)))
        .sort((a, b) => a.op.createdAt.localeCompare(b.op.createdAt)).map(({ e, op }) => ({ date: op.occurredOn, amount: -BigInt(e.deltaMinor) })),
      actions: actions.slice(1).map((b) => [b.textContent, () => b.click()]) }))));
    return h("details", { className: "card" },
      h("summary", { className: "row" }, h("span", { textContent: `${debt.name} (${debt.direction === "payable" ? "I owe" : "owed to me"})` }), h("strong", { textContent: `${money(left)} left` })),
      h("div", { className: "stack" }, h("progress", { max: Number(owed) || 1, value: Number(paid), ariaLabel: "Repaid" }),
        h("p", { textContent: `${money(paid)} of ${money(owed)} settled` }), ...actions, ...history));
  });

  const out = [h("h2", { className: "section-heading", textContent: "Debts (EUR)" }), add, ...cards];
  if (legacyDebts.length) {
    out.push(h("p", { className: "warning", textContent: `Hidden legacy non-EUR debts (${legacyDebts.length}): preserved safely in database/backups, excluded from EUR calculations.` }));
  }
  return out;
}
