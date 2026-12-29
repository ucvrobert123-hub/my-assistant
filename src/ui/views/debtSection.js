import { h } from "./shared.js";
import { present } from "../components/presentation.js";
import { goalSlides } from "./goalSlides.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction, toast } from "../components/overlay.js";
import { openDebt, changeDebt, reverse, remaining, debtPrincipal, debtPaid, updateDebt, archiveDebt, activeAccounts } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";

export function debtSection({ debts, debt_entries: entries, operations, accounts }, refresh) {
  const button = (text, onclick) => h("button", { type: "button", className: "btn", textContent: text, onclick });
  const reversed = new Set(operations.map((o) => o.reversesOperationId));
  const add = button("Add debt", () => formSheet("Add debt",
    [input("name", "Person or debt name"), select("direction", "Direction", [["payable", "I owe"], ["receivable", "Owed to me"]]),
      input("amount", "Amount in EUR", "decimal")], openDebt, refresh));

  const cards = debts.filter((d) => !d.archived).map((debt) => {
    const money = (v) => formatAmount(v, debt.currency);
    const left = remaining(entries, debt.id);
    const principal = debtPrincipal(entries, operations, debt.id);
    const paid = debtPaid(entries, operations, debt.id);
    const usable = activeAccounts(accounts).filter((a) => a.currency === debt.currency).map((a) => [a.id, a.name]);
    const historical = debt.currency !== BASE_CURRENCY;
    const actions = [];
    if (!historical) {
      actions.push(button("Edit", () => {
        const name = input("name", "Person or debt name");
        name.value = debt.name;
        formSheet("Edit debt", [name], (_, d) => updateDebt(debt.id, { ...d, updatedAt: debt.updatedAt || "" }), refresh);
      }));
      actions.push(button("Adjust debt", () => formSheet("Adjust debt",
        [input("amount", "Change (+ or -)"), input("reason", "Reason")], (id, d) => changeDebt(id, { ...d, debtId: debt.id }), refresh)));
      if (left > 0n && usable.length) actions.unshift(button("Record repayment", () => formSheet("Record repayment",
        [select("accountId", "Account", usable), input("amount", "Amount in EUR", "decimal")], (id, d) => changeDebt(id, { ...d, debtId: debt.id }), refresh)));
      if (left === 0n) actions.push(button("Archive", async () => {
        if (!(await confirmAction("Archive debt", "The settled debt stays in history and leaves the active list.", "Archive"))) return;
        try { await archiveDebt(debt.id, true, debt); toast("Debt archived."); await refresh(); }
        catch (err) { toast(err.message, "error"); }
      }));
    } else {
      actions.push(h("p", { className: "warning", textContent: `Historical ${debt.currency} debt. Original values are preserved. New repayments are not recorded in ${debt.currency}.` }));
    }

    const history = entries.filter((e) => e.debtId === debt.id).map((e) => ({ e, op: operations.find((o) => o.id === e.operationId) }))
      .filter((x) => x.op)
      .sort((a, b) => b.op.createdAt.localeCompare(a.op.createdAt)).map(({ e, op }) => {
        const row = h("div", { className: "row", "data-search-record": `repayment:${e.id}` }, h("span", { textContent: `${op.occurredOn}, ${op.type.replaceAll("_", " ")}${reversed.has(op.id) ? " (reversed)" : ""}` }),
          h("span", { textContent: money(e.deltaMinor) }));
        if (!historical && !["opening_debt", "reversal"].includes(op.type) && !reversed.has(op.id)) row.append(button("Reverse", async () => {
          if (!(await confirmAction("Reverse entry", "Debt and any cash movement are reversed together.", "Reverse"))) return;
          try { await reverse(op.id); toast("Entry reversed."); await refresh(); }
          catch (err) { toast(err.message, "error"); }
        }));
        return row;
      });

    actions.unshift(button("Open presentation", () => present(debt.name, goalSlides({ currency: debt.currency, current: paid, target: principal || 1n,
      currentLabel: `Settled so far. ${money(left)} still ${debt.direction === "payable" ? "to pay" : "to receive"}.`,
      entries: entries.filter((e) => e.debtId === debt.id).map((e) => ({ e, op: operations.find((o) => o.id === e.operationId) }))
        .filter(({ e, op }) => op && (op.type === "debt_payment" || op.type === "debt_receipt" || (op.type === "reversal" && e.deltaMinor > 0)))
        .sort((a, b) => a.op.createdAt.localeCompare(b.op.createdAt)).map(({ e, op }) => ({ date: op.occurredOn, amount: -BigInt(e.deltaMinor) })),
      actions: actions.slice(1).filter((b) => b.tagName === "BUTTON").map((b) => [b.textContent, () => b.click()]) }))));
    return h("details", { className: "card", "data-search-record": `debt:${debt.id}` },
      !historical ? h("button", { type: "button", className: "btn", hidden: true, "data-search-edit": `debt:${debt.id}`, onclick: () => {
        const name = input("name", "Person or debt name");
        name.value = debt.name;
        formSheet("Edit debt", [name], (_, d) => updateDebt(debt.id, { ...d, updatedAt: debt.updatedAt || "" }), refresh);
      } }) : null,
      h("summary", { className: "row" }, h("span", { textContent: `${debt.name} (${debt.direction === "payable" ? "I owe" : "owed to me"})` }), h("strong", { textContent: `${money(left)} left` })),
      h("div", { className: "stack" }, h("progress", { max: Number(principal) || 1, value: Number(paid), ariaLabel: "Repaid" }),
        h("p", { textContent: `${money(paid)} of ${money(principal)} settled` }), ...actions, ...history));
  });

  return [h("h2", { className: "section-heading", textContent: "Debts" }), add, ...cards];
}
