import { h, view } from "./shared.js";
import { input, select, formSheet } from "../components/forms.js";
import { distributeButton } from "./distribute.js";
import { planSection } from "./planSection.js";
import { reportSection } from "./reportSection.js";
import { debtSection } from "./debtSection.js";
import { confirmAction, toast } from "../components/overlay.js";
import { load, openAccount, post, reverse, balance, move, adjust, addCategory } from "../../finance/service.js";
import { formatAmount } from "../../finance/money.js";

export const financeView = {
  id: "finance", label: "Finance", title: "Finance — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, h("p", { textContent: "Loading…" }));
    const button = (text, onclick) => h("button", { type: "button", className: "btn", textContent: text, onclick });
    async function refresh() {
      const data = await load();
      const { categories, accounts, operations, ledger_transactions: rows } = data;
      accounts.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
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
      const actions = [button("Add account", () => formSheet("Add account",
        [input("name", "Account name"), select("currency", "Currency", [["EUR", "EUR"], ["RON", "RON"]]), input("amount", "Opening balance", "decimal")], openAccount, refresh))];
      if (accounts.length) actions.push(button("Add entry", () => formSheet("Add entry",
        [select("accountId", "Account", accounts.map((a) => [a.id, `${a.name} (${a.currency})`])),
          select("type", "Type", [["expense", "Expense"], ["income", "Income"]]), input("amount", "Amount", "decimal"), input("description", "Description"), select("categoryId", "Category", [["", "No category"], ...categories.map((c) => [c.id, `${c.name} (${c.kind})`])])], post, refresh)));
      const list = accounts.map((a) => [a.id, `${a.name} (${a.currency})`]);
      const moving = (type, title, extra) => button(title, () => formSheet(title,
        [select("from", "From account", list), select("to", "To account", list), input("amount", "Amount sent", "decimal"), ...extra()],
        (id, data) => move(id, type, data), refresh));
      if (accounts.length > 1) actions.push(moving("transfer", "Transfer", () => []), moving("conversion", "Convert", () => [input("received", "Amount received", "decimal")]));
      if (accounts.length) actions.push(button("Adjust cash", () => formSheet("Adjust cash",
        [select("accountId", "Account", list), input("amount", "Change (+ or -)"), input("reason", "Reason")], adjust, refresh)));
      actions.push(button("Add category", () => formSheet("Add category",
        [input("name", "Category name"), select("kind", "Category kind", [["expense", "Expense"], ["income", "Income"]])], addCategory, refresh)));
      const cards = accounts.map((a) => {
        const total = balance(rows, a.id);
        return h("details", { className: "card" },
          h("summary", { className: "row" }, h("span", { textContent: a.name }),
            h("strong", { textContent: formatAmount(total, a.currency) + (total < 0n ? " (negative)" : "") })),
          ...sorted.flatMap((op) => rows.filter((r) => r.operationId === op.id && r.accountId === a.id).map((r) => line(op, r))));
      });
      if (accounts.length) actions.unshift(distributeButton(data, refresh));
      body.replaceChildren(...actions, ...(cards.length ? cards : [h("p", { textContent: "No accounts yet." })]), ...debtSection(data, refresh), ...planSection(data, refresh), ...reportSection(data));
    }
    refresh().catch((e) => body.replaceChildren(h("p", { textContent: `Storage error: ${e.message}` })));
    return view("Finance", body);
  }
};
