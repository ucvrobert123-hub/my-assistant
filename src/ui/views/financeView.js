import { h, view } from "./shared.js";
import { load, openAccount, post, reverse, balance } from "../../finance/service.js";
import { formatAmount } from "../../finance/money.js";

const input = (name, label) => h("input", { name, placeholder: label, ariaLabel: label, className: "field", autocomplete: "off" });
const select = (name, label, options) => h("select", { name, className: "field", ariaLabel: label },
  ...options.map(([value, text]) => h("option", { value, textContent: text })));

function form(title, fields, action, done, status) {
  const id = crypto.randomUUID();
  const button = h("button", { className: "btn", textContent: title });
  const el = h("form", { className: "panel stack" }, h("h2", { className: "panel__title", textContent: title }), ...fields, button);
  el.onsubmit = async (event) => {
    event.preventDefault();
    button.disabled = true;
    try {
      await action(id, Object.fromEntries(new FormData(el)));
      status.textContent = "Saved.";
      await done();
    } catch (e) { status.textContent = e.message; button.disabled = false; }
  };
  return el;
}

export const financeView = {
  id: "finance", label: "Finance", title: "Finance — My Assistant",
  render() {
    const status = h("p", { role: "status" });
    const body = h("div", { className: "stack" });
    async function refresh() {
      const { accounts, operations, ledger_transactions: rows } = await load();
      const reversed = new Set(operations.map((o) => o.reversesOperationId));
      const parts = accounts.map((a) => h("div", { className: "row" }, h("span", { textContent: a.name }),
        h("strong", { textContent: formatAmount(balance(rows, a.id), a.currency) + (balance(rows, a.id) < 0n ? " (negative balance)" : "") })));
      parts.push(form("Add account", [input("name", "Account name"), select("currency", "Currency", [["EUR", "EUR"], ["RON", "RON"]]), input("amount", "Opening balance")], openAccount, refresh, status));
      if (accounts.length) {
        parts.push(form("Add entry", [select("accountId", "Account", accounts.map((a) => [a.id, `${a.name} (${a.currency})`])),
          select("type", "Type", [["expense", "Expense"], ["income", "Income"]]), input("amount", "Amount"), input("description", "Description")], post, refresh, status));
      }
      for (const op of operations.sort((x, y) => y.createdAt.localeCompare(x.createdAt))) {
        const row = rows.find((r) => r.operationId === op.id);
        const note = op.description || op.type.replace("_", " ");
        const line = h("div", { className: "row" },
          h("span", { textContent: `${op.occurredOn}, ${note}${reversed.has(op.id) ? " (reversed)" : ""}` }),
          h("span", { textContent: formatAmount(row.amountMinor, row.currency) }));
        if (["income", "expense"].includes(op.type) && !reversed.has(op.id)) {
          line.append(h("button", { className: "btn", textContent: "Reverse", onclick: async () => {
            if (!confirm("Reverse this entry?")) return;
            try { await reverse(op.id); status.textContent = "Reversed."; await refresh(); }
            catch (e) { status.textContent = e.message; }
          } }));
        }
        parts.push(line);
      }
      body.replaceChildren(...parts);
    }
    refresh().catch((e) => (status.textContent = `Storage error: ${e.message}`));
    return view("Finance", status, body);
  }
};
