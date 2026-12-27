import { h } from "./shared.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction } from "../components/overlay.js";
import { distribute, remaining } from "../../finance/service.js";
import { parseAmount, formatAmount, BASE_CURRENCY } from "../../finance/money.js";

export function distributeButton(data, refresh) {
  const eurAccounts = data.accounts.filter((a) => a.currency === BASE_CURRENCY);
  const targets = [
    ...data.savings_goals.filter((g) => g.currency === BASE_CURRENCY).map((g) => ({ ...g, key: `goal:${g.id}`, name: `Save to ${g.name}` })),
    ...data.debts.filter((d) => d.currency === BASE_CURRENCY && d.direction === "payable" && remaining(data.debt_entries, d.id) > 0n).map((d) => ({ key: `debt:${d.id}`, name: `Repay ${d.name}`, currency: d.currency }))
  ];
  const submit = async (id, { accountId, income, ...amounts }) => {
    const account = eurAccounts.find((a) => a.id === accountId);
    if (!account) throw new Error("Choose an EUR account.");
    const parts = Object.entries(amounts).filter(([, v]) => v.trim()).map(([key, v]) => {
      const [type, targetId] = key.split(":");
      return { type, targetId, value: parseAmount(v), name: targets.find((t) => t.key === key).name };
    });
    const lines = [income.trim() && `Record income of ${formatAmount(parseAmount(income), BASE_CURRENCY)}`,
      ...parts.map((p) => `${p.name}: ${formatAmount(p.value, BASE_CURRENCY)}${p.type === "goal" ? " (earmark, no money moves)" : " (leaves the account)"}`)].filter(Boolean);
    if (!(await confirmAction("Confirm EUR allocation plan", lines.join(". "), "Confirm"))) throw new Error("Nothing was saved.");
    await distribute(id, { accountId, income: income.trim(), parts });
  };
  return h("button", { type: "button", className: "btn", textContent: "Allocate income (EUR)", onclick: () => formSheet("Allocate income (EUR)",
    [select("accountId", "EUR Account", eurAccounts.map((a) => [a.id, `${a.name} (EUR)`])),
      input("income", "New income in EUR (empty if already recorded)", "decimal"),
      ...targets.map((t) => input(t.key, `${t.name} (EUR)`, "decimal")),
      ...(targets.length ? [] : [h("p", { textContent: "Add an EUR savings goal or debt first." })])], submit, refresh) });
}
