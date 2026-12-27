import { h } from "./shared.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction } from "../components/overlay.js";
import { distribute, remaining } from "../../finance/service.js";
import { parseAmount, formatAmount } from "../../finance/money.js";

export function distributeButton(data, refresh) {
  const targets = [
    ...data.savings_goals.map((g) => ({ ...g, key: `goal:${g.id}`, name: `Save to ${g.name}` })),
    ...data.debts.filter((d) => d.direction === "payable" && remaining(data.debt_entries, d.id) > 0n).map((d) => ({ key: `debt:${d.id}`, name: `Repay ${d.name}`, currency: d.currency }))
  ];
  const submit = async (id, { accountId, income, ...amounts }) => {
    const { currency } = data.accounts.find((a) => a.id === accountId);
    const parts = Object.entries(amounts).filter(([, v]) => v.trim()).map(([key, v]) => {
      const [type, targetId] = key.split(":");
      return { type, targetId, value: parseAmount(v), name: targets.find((t) => t.key === key).name };
    });
    const lines = [income.trim() && `Record income of ${formatAmount(parseAmount(income), currency)}`,
      ...parts.map((p) => `${p.name}: ${formatAmount(p.value, currency)}${p.type === "goal" ? " (earmark, no money moves)" : " (leaves the account)"}`)].filter(Boolean);
    if (!(await confirmAction("Confirm plan", lines.join(". "), "Confirm"))) throw new Error("Nothing was saved.");
    await distribute(id, { accountId, income: income.trim(), parts });
  };
  return h("button", { type: "button", className: "btn", textContent: "Allocate income", onclick: () => formSheet("Allocate income",
    [select("accountId", "Account", data.accounts.map((a) => [a.id, `${a.name} (${a.currency})`])), input("income", "New income (empty if already recorded)", "decimal"),
      ...targets.map((t) => input(t.key, `${t.name} (${t.currency})`, "decimal")), ...(targets.length ? [] : [h("p", { textContent: "Add a savings goal or a debt first." })])], submit, refresh) });
}
