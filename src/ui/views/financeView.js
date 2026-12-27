import { h, view } from "./shared.js";
import { input, select, formSheet } from "../components/forms.js";
import { distributeButton } from "./distribute.js";
import { planSection } from "./planSection.js";
import { reportSection } from "./reportSection.js";
import { debtSection } from "./debtSection.js";
import { confirmAction, toast } from "../components/overlay.js";
import { load, openAccount, post, reverse, balance, move, adjust, addCategory } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";

export const financeView = {
  id: "finance", label: "Finance", title: "Finance — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, h("p", { textContent: "Loading…" }));
    const button = (text, onclick) => h("button", { type: "button", className: "btn", textContent: text, onclick });
    async function refresh() {
      const data = await load();
      const { categories, accounts, operations, ledger_transactions: rows } = data;
      const eurAccounts = accounts.filter((a) => a.currency === BASE_CURRENCY).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const reversed = new Set(operations.map((o) => o.reversesOperationId));
      const line = (op, row) => {
        const el = h("div", { className: "row" },
          h("span", { textContent: `${op.occurredOn}, ${op.description || op.type.replace("_", " ")}${op.categoryId ? ` [${categories.find((c) => c.id === op.categoryId)?.name}]` : ""}${reversed.has(op.id) ? " (reversed)" : ""}` }),
          h("span", { textContent: formatAmount(row.amountMinor, row.currency) }));
        if (op.type !== "opening_cash" && op.type !== "reversal" && !reversed.has(op.id)) el.append(button("Reverse", async () => {
          if (!(await confirmAction("Reverse entry", "A counter-entry will be added. The original stays in history.", "Reverse"))) return;
          try { await reverse(op.id); toast("Entry reversed."); await refresh(); }
          catch (e) { toast(e.message, "error"); }
        }));
        return el;
      };
      const sorted = operations.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const actions = [button("Add account (EUR)", () => formSheet("Add account (EUR)",
        [input("name", "Account name"), input("amount", "Opening balance (EUR)", "decimal")], openAccount, refresh))];
      const list = eurAccounts.map((a) => [a.id, `${a.name} (EUR)`]);
      if (eurAccounts.length) actions.push(button("Add entry (EUR)", () => formSheet("Add entry (EUR)",
        [select("accountId", "Account", list),
          select("type", "Type", [["expense", "Expense"], ["income", "Income"]]),
          input("amount", "Amount (EUR)", "decimal"), input("description", "Description"),
          select("categoryId", "Category", [["", "No category"], ...categories.map((c) => [c.id, `${c.name} (${c.kind})`])])], post, refresh)));
      if (eurAccounts.length > 1) actions.push(button("Transfer (EUR)", () => formSheet("Transfer (EUR)",
        [select("from", "From account", list), select("to", "To account", list), input("amount", "Amount sent (EUR)", "decimal")],
        (id, d) => move(id, "transfer", d), refresh)));
      if (eurAccounts.length) actions.push(button("Adjust cash (EUR)", () => formSheet("Adjust cash (EUR)",
        [select("accountId", "Account", list), input("amount", "Change (+ or -)"), input("reason", "Reason")], adjust, refresh)));
      actions.push(button("Add category", () => formSheet("Add category",
        [input("name", "Category name"), select("kind", "Category kind", [["expense", "Expense"], ["income", "Income"]])], addCategory, refresh)));

      const cards = eurAccounts.map((a) => {
        const total = balance(rows, a.id);
        return h("details", { className: "card" },
          h("summary", { className: "row" }, h("span", { textContent: a.name }),
            h("strong", { textContent: formatAmount(total, a.currency) + (total < 0n ? " (negative)" : "") })),
          ...sorted.flatMap((op) => rows.filter((r) => r.operationId === op.id && r.accountId === a.id).map((r) => line(op, r))));
      });
      if (eurAccounts.length) actions.unshift(distributeButton(data, refresh));
      body.replaceChildren(...actions, ...(cards.length ? cards : [h("p", { textContent: "No EUR accounts yet." })]),
        ...debtSection(data, refresh), ...planSection(data, refresh), ...reportSection(data));
    }
    refresh().catch((e) => body.replaceChildren(h("p", { textContent: `Storage error: ${e.message}` })));
    return view("Finance", body);
  }
};
