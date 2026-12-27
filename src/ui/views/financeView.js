import { h, view } from "./shared.js";
import { input, select, formSheet } from "../components/forms.js";
import { distributeButton } from "./distribute.js";
import { planSection } from "./planSection.js";
import { reportSection } from "./reportSection.js";
import { debtSection } from "./debtSection.js";
import { confirmAction, toast } from "../components/overlay.js";
import { present } from "../components/presentation.js";
import { debtSlides, emergencyFundSlides, savingsSlides, budgetSlides } from "./financeSlides.js";
import { load, openAccount, post, reverse, balance, move, adjust, addCategory, monthly } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";

const button = (text, onclick, cls = "btn") => h("button", { type: "button", className: cls, textContent: text, onclick });
const heading = (text) => h("h2", { className: "section-heading", textContent: text });

export const financeView = {
  id: "finance", label: "Finance", title: "Finance — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, h("p", { className: "kpi-sub", textContent: "Loading financial center…" }));
    async function refresh() {
      const data = await load();
      const month = new Date().toLocaleDateString("en-CA").slice(0, 7);
      const eurAccounts = data.accounts.filter((a) => a.currency === BASE_CURRENCY);
      const totalBal = eurAccounts.reduce((s, a) => s + balance(data.ledger_transactions, a.id), 0n);
      const m = monthly(data, month, BASE_CURRENCY);

      const summaryGrid = h("div", { className: "bento-grid" },
        h("div", { className: "panel" },
          h("span", { className: "section-heading", textContent: "Total Balance (EUR)" }),
          h("span", { className: "kpi-value", textContent: eurAccounts.length ? formatAmount(totalBal, BASE_CURRENCY) : "—" }),
          h("span", { className: "kpi-sub", textContent: `${eurAccounts.length} EUR accounts` })
        ),
        h("div", { className: "panel" },
          h("span", { className: "section-heading", textContent: `Income (${month})` }),
          h("span", { className: "kpi-value", textContent: formatAmount(m.income, BASE_CURRENCY) }),
          h("span", { className: "kpi-sub", textContent: "Recorded EUR inflows" })
        ),
        h("div", { className: "panel" },
          h("span", { className: "section-heading", textContent: `Expenses (${month})` }),
          h("span", { className: "kpi-value", textContent: formatAmount(m.expense, BASE_CURRENCY) }),
          h("span", { className: "kpi-sub", textContent: `Net flow: ${formatAmount(m.flow, BASE_CURRENCY)}` })
        )
      );

      const slideTriggers = h("div", { className: "shortcut-grid" },
        button("Debts Slides", () => present("Debts Presentation (EUR)", debtSlides(data))),
        button("Emergency Fund Slides", () => present("Emergency Fund Presentation (EUR)", emergencyFundSlides(data))),
        button("Savings Slides", () => present("Savings Presentation (EUR)", savingsSlides(data))),
        button("Budgets Slides", () => present(`Budgets Presentation (${month})`, budgetSlides(data, month)))
      );

      const actions = h("div", { className: "row" },
        button("Add account", () => formSheet("Add account (EUR)", [input("name", "Account name"),
          select("type", "Type", [["checking", "Checking"], ["savings", "Savings"], ["cash", "Cash"], ["card", "Card"]]),
          input("opening", "Opening balance (EUR), optional", "decimal")], openAccount, refresh), "btn btn--primary"),
        button("Add category", () => formSheet("Add category", [input("name", "Category name")], addCategory, refresh)),
        distributeButton(data, refresh)
      );

      const accountCards = eurAccounts.length
        ? h("div", { className: "bento-grid" }, ...eurAccounts.map((a) => {
            const bal = balance(data.ledger_transactions, a.id);
            return h("div", { className: "panel" },
              h("div", { className: "row" }, h("strong", { textContent: a.name }), h("span", { className: "badge-domain", textContent: a.type })),
              h("span", { className: "kpi-value", textContent: formatAmount(bal, BASE_CURRENCY) }),
              h("div", { className: "row" },
                button("Record", () => formSheet(`Record (${a.name})`, [
                  select("kind", "Type", [["expense", "Expense"], ["income", "Income"]]),
                  input("amount", "Amount (EUR)", "decimal"),
                  select("categoryId", "Category", [["", "Uncategorized"], ...data.categories.map((c) => [c.id, c.name])]),
                  input("description", "Note, optional")
                ], (id, d) => post(id, { ...d, accountId: a.id }), refresh)),
                button("Transfer", () => formSheet(`Transfer from ${a.name}`, [
                  select("toId", "To account", eurAccounts.filter((x) => x.id !== a.id).map((x) => [x.id, x.name])),
                  input("amount", "Amount (EUR)", "decimal"), input("description", "Note, optional")
                ], (id, d) => move(id, { ...d, fromId: a.id }), refresh)),
                button("Adjust", () => formSheet(`Adjust ${a.name}`, [input("amount", "New balance (EUR)", "decimal"), input("reason", "Reason, optional")],
                  (id, d) => adjust(id, { ...d, accountId: a.id }), refresh))
              )
            );
          }))
        : h("div", { className: "empty-state", textContent: "No EUR accounts yet. Add one to begin tracking." });

      const ops = [...data.operations].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 15).map((o) => {
        const line = h("div", { className: "row" }, h("span", { textContent: `${o.occurredOn} · ${o.description || o.type.replaceAll("_", " ")}` }));
        if (o.type !== "reversal" && !data.operations.some((r) => r.reversesOperationId === o.id)) {
          line.append(button("Reverse", async () => {
            if (!(await confirmAction("Reverse entry", "This adds a reversing entry and keeps history intact.", "Reverse"))) return;
            try { await reverse(o.id); toast("Reversed."); await refresh(); } catch (e) { toast(e.message, "error"); }
          }));
        }
        return line;
      });

      const sections = [
        ["Accounts & Balances", accountCards],
        ["Goals & Budgets", planSection(data, refresh)],
        ["Debts", debtSection(data, refresh)],
        ["Reports", reportSection(data)],
        ["Activity Log", h("div", { className: "panel" }, ...(ops.length ? ops : [h("p", { className: "kpi-sub", textContent: "No transactions recorded yet." })]))]
      ].map(([title, el]) => h("details", { className: "card", open: title === "Accounts & Balances" },
        h("summary", { className: "row" }, h("strong", { textContent: title })), h("div", { className: "stack", style: "padding-bottom:16px" }, el)));

      body.replaceChildren(summaryGrid, slideTriggers, actions, ...sections);
    }
    refresh().catch((e) => body.replaceChildren(h("p", { className: "warning", textContent: `Storage error: ${e.message}` })));
    return view("Finance", body);
  }
};
