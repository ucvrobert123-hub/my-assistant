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
import { formatAmount, CURRENCIES } from "../../finance/money.js";

const button = (text, onclick, cls = "btn") => h("button", { type: "button", className: cls, textContent: text, onclick });
const heading = (text) => h("h2", { className: "section-heading", textContent: text });

export const financeView = {
  id: "finance", label: "Finance", title: "Finance — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, h("p", { className: "kpi-sub", textContent: "Loading financial center…" }));
    async function refresh() {
      const data = await load();
      const month = new Date().toLocaleDateString("en-CA").slice(0, 7);
      const currencies = [...new Set(data.accounts.map((a) => a.currency))];

      const summaryGrid = h("div", { className: "bento-grid" },
        ...(currencies.length ? currencies.map((currency) => {
          const accounts = data.accounts.filter((a) => a.currency === currency);
          const totalBal = accounts.reduce((s, a) => s + balance(data.ledger_transactions, a.id), 0n);
          const m = monthly(data, month, currency);
          return h("div", { className: "panel" },
            h("span", { className: "section-heading", textContent: `Balance (${currency})` }),
            h("span", { className: "kpi-value", textContent: formatAmount(totalBal, currency) }),
            h("span", { className: "kpi-sub", textContent: `${accounts.length} accounts · income ${formatAmount(m.income, currency)} · expenses ${formatAmount(m.expense, currency)}` })
          );
        }) : [h("div", { className: "panel" },
          h("span", { className: "section-heading", textContent: "Balances" }),
          h("span", { className: "kpi-value", textContent: "—" }),
          h("span", { className: "kpi-sub", textContent: "Add a EUR or RON account to begin." })
        )])
      );

      const slideTriggers = h("div", { className: "shortcut-grid" },
        button("Debts Slides", () => present("Debts Presentation", debtSlides(data))),
        button("Emergency Fund Slides", () => present("Emergency Fund Presentation", emergencyFundSlides(data))),
        button("Savings Slides", () => present("Savings Presentation", savingsSlides(data))),
        button("Budgets Slides", () => present(`Budgets Presentation (${month})`, budgetSlides(data, month)))
      );

      const actions = h("div", { className: "row" },
        button("Add account", () => formSheet("Add account", [
          input("name", "Account name"),
          select("currency", "Currency", CURRENCIES),
          select("type", "Type", [["checking", "Checking"], ["savings", "Savings"], ["cash", "Cash"], ["card", "Card"]]),
          input("opening", "Opening balance, optional", "decimal")
        ], openAccount, refresh), "btn btn--primary"),
        button("Add category", () => formSheet("Add category", [
          input("name", "Category name"),
          select("kind", "Kind", [["expense", "Expense"], ["income", "Income"]])
        ], addCategory, refresh)),
        distributeButton(data, refresh)
      );

      const accountCards = data.accounts.length
        ? h("div", { className: "bento-grid" }, ...data.accounts.map((a) => {
            const bal = balance(data.ledger_transactions, a.id);
            const peers = data.accounts.filter((x) => x.id !== a.id);
            return h("div", { className: "panel" },
              h("div", { className: "row" }, h("strong", { textContent: a.name }), h("span", { className: "badge-domain", textContent: `${a.currency}${a.type ? ` · ${a.type}` : ""}` })),
              h("span", { className: "kpi-value", textContent: formatAmount(bal, a.currency) }),
              h("div", { className: "row" },
                button("Record", () => formSheet(`Record (${a.name})`, [
                  select("kind", "Type", [["expense", "Expense"], ["income", "Income"]]),
                  input("amount", `Amount (${a.currency})`, "decimal"),
                  select("categoryId", "Category", [["", "Uncategorized"], ...data.categories.map((c) => [c.id, `${c.name} (${c.kind || "unset"})`])]),
                  input("description", "Note, optional")
                ], (id, d) => post(id, { ...d, accountId: a.id }), refresh)),
                ...(peers.length ? [button("Transfer", () => formSheet(`Transfer from ${a.name}`, [
                  select("toId", "To account", peers.map((x) => [x.id, `${x.name} (${x.currency})`])),
                  input("amount", `Amount sent (${a.currency})`, "decimal"),
                  input("received", "Amount received, required for EUR/RON conversion", "decimal"),
                  input("description", "Note, optional")
                ], (id, d) => move(id, { ...d, fromId: a.id }), refresh))] : []),
                button("Adjust", () => formSheet(`Adjust ${a.name}`, [
                  input("amount", `Adjustment in ${a.currency}, use minus to reduce`, "decimal"),
                  input("reason", "Reason")
                ], (id, d) => adjust(id, { ...d, accountId: a.id }), refresh))
              )
            );
          }))
        : h("div", { className: "empty-state", textContent: "No accounts yet. Add a EUR or RON account to begin tracking." });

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
