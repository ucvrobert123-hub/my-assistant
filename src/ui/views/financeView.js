import { h, view } from "./shared.js";
import { input, select, formSheet, labeled } from "../components/forms.js";
import { distributeButton } from "./distribute.js";
import { planSection } from "./planSection.js";
import { reportSection } from "./reportSection.js";
import { debtSection } from "./debtSection.js";
import { confirmAction, toast, openMenu } from "../components/overlay.js";
import { present } from "../components/presentation.js";
import { debtSlides, emergencyFundSlides, savingsSlides, budgetSlides, financeOverviewSlides } from "./financeSlides.js";
import { load, openAccount, post, reverse, balance, move, adjust, addCategory, monthly } from "../../finance/service.js";
import { formatAmount, CURRENCIES } from "../../finance/money.js";
import { heroCard } from "../components/kit_signature.js";

const button = (text, onclick, cls = "btn") => h("button", { type: "button", className: cls, textContent: text, onclick });

function operationAmount(data, op) {
  const rows = data.ledger_transactions.filter((r) => r.operationId === op.id);
  if (!rows.length) return null;
  const currency = rows[0].currency;
  const total = rows.reduce((s, r) => s + BigInt(r.amountMinor), 0n);
  return { total, currency, account: data.accounts.find((a) => a.id === rows[0].accountId)?.name || "Account" };
}

export const financeView = {
  id: "finance", label: "Finance", title: "Finance — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, h("p", { className: "kpi-sub", textContent: "Loading financial center…" }));
    async function refresh() {
      const data = await load();
      const month = new Date().toLocaleDateString("en-CA").slice(0, 7);
      const currencies = [...new Set(data.accounts.map((a) => a.currency))];
      const primary = currencies[0];
      const primaryAccounts = data.accounts.filter((a) => a.currency === primary);
      const primaryTotal = primaryAccounts.reduce((s, a) => s + balance(data.ledger_transactions, a.id), 0n);
      const primaryFlow = primary ? monthly(data, month, primary) : { income: 0n, expense: 0n, flow: 0n };

      const hero = heroCard({
        eyebrow: `This month · ${month}`,
        title: "Private treasury",
        value: primary ? formatAmount(primaryTotal, primary) : "No balance yet",
        subtitle: currencies.length
          ? currencies.map((currency) => {
            const accounts = data.accounts.filter((a) => a.currency === currency);
            const total = accounts.reduce((s, a) => s + balance(data.ledger_transactions, a.id), 0n);
            const flow = monthly(data, month, currency);
            return `${currency}: ${formatAmount(total, currency)} · in ${formatAmount(flow.income, currency)} · out ${formatAmount(flow.expense, currency)}`;
          }).join(" · ")
          : "Add a EUR or RON account to begin.",
        meta: primary ? [
          ["Income", formatAmount(primaryFlow.income, primary)],
          ["Expenses", formatAmount(primaryFlow.expense, primary)],
          ["Net flow", formatAmount(primaryFlow.flow, primary)],
          ["Accounts", String(data.accounts.length)]
        ] : [],
        actions: [
          button("Finance Presentation", () => present("Finance Presentation", financeOverviewSlides(data)), "btn btn--primary"),
          button("Finance actions", () => openMenu("Finance actions", [
            ["Open finance presentation", () => present("Finance Presentation", financeOverviewSlides(data))],
            ["Add account", () => formSheet("Add account", [
              input("name", "Account name"),
              select("currency", "Currency", CURRENCIES),
              select("type", "Type", [["checking", "Checking"], ["savings", "Savings"], ["cash", "Cash"], ["card", "Card"]]),
              input("opening", "Opening balance, optional", "decimal")
            ], openAccount, refresh)],
            ["Add category", () => formSheet("Add category", [
              input("name", "Category name"),
              select("kind", "Kind", [["expense", "Expense"], ["income", "Income"]])
            ], addCategory, refresh)]
          ]))
        ]
      });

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
            const record = () => formSheet(`Record (${a.name})`, [
              select("kind", "Type", [["expense", "Expense"], ["income", "Income"]]),
              input("amount", `Amount (${a.currency})`, "decimal"),
              select("categoryId", "Category", [["", "Uncategorized"], ...data.categories.map((c) => [c.id, `${c.name} (${c.kind || "unset"})`])]),
              input("description", "Note, optional")
            ], (id, d) => post(id, { ...d, accountId: a.id }), refresh);
            const transfer = () => formSheet(`Transfer from ${a.name}`, [
              select("toId", "To account", peers.map((x) => [x.id, `${x.name} (${x.currency})`])),
              input("amount", `Amount sent (${a.currency})`, "decimal"),
              input("received", "Amount received, required for EUR/RON conversion", "decimal"),
              input("description", "Note, optional")
            ], (id, d) => move(id, { ...d, fromId: a.id }), refresh);
            const adjustBal = () => formSheet(`Adjust ${a.name}`, [
              input("amount", `Adjustment in ${a.currency}, use minus to reduce`, "decimal"),
              input("reason", "Reason")
            ], (id, d) => adjust(id, { ...d, accountId: a.id }), refresh);
            return h("div", { className: "panel" },
              h("div", { className: "row" }, h("strong", { textContent: a.name }), h("span", { className: "badge-domain", textContent: `${a.currency}${a.type ? ` · ${a.type}` : ""}` })),
              h("span", { className: "kpi-value", textContent: formatAmount(bal, a.currency) }),
              h("div", { className: "row" },
                button("Record", record),
                ...(peers.length ? [button("Transfer", transfer)] : []),
                button("Actions", () => openMenu(a.name, [
                  ["Record income or expense", record],
                  ...(peers.length ? [["Transfer", transfer]] : []),
                  ["Adjust balance", adjustBal]
                ]))
              )
            );
          }))
        : h("div", { className: "empty-state", textContent: "No accounts yet. Add a EUR or RON account to begin tracking." });

      const search = input("search", "Search transactions");
      const kind = select("kind", "Type", [["all", "All types"], ["income", "Income"], ["expense", "Expense"], ["transfer", "Transfer"], ["conversion", "Conversion"]]);
      const list = h("div", { className: "stack" });
      const drawOps = () => {
        const q = search.value.trim().toLowerCase();
        const ops = [...data.operations].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).filter((o) => {
          const hay = `${o.occurredOn} ${o.description || ""} ${o.type}`.toLowerCase();
          return (!q || hay.includes(q)) && (kind.value === "all" || o.type === kind.value);
        }).slice(0, 30);
        if (!ops.length) {
          list.replaceChildren(h("p", { className: "empty-state", textContent: data.operations.length ? "No transactions match this filter." : "No transactions recorded yet." }));
          return;
        }
        list.replaceChildren(...ops.map((o) => {
          const money = operationAmount(data, o);
          const amountClass = !money ? "amount--neutral" : money.total > 0n ? "amount--in" : money.total < 0n ? "amount--out" : "amount--neutral";
          const row = h("div", { className: "txn" },
            h("div", { className: "stack-xs" },
              h("strong", { textContent: o.description || o.type.replaceAll("_", " ") }),
              h("div", { className: "txn__meta" }, h("span", { textContent: o.occurredOn }), h("span", { textContent: o.type.replaceAll("_", " ") }), money ? h("span", { textContent: money.account }) : null)
            ),
            h("div", { className: "stack-xs" },
              money ? h("span", { className: `txn__amount ${amountClass}`, textContent: formatAmount(money.total, money.currency) }) : h("span"),
              o.type !== "reversal" && !data.operations.some((r) => r.reversesOperationId === o.id)
                ? button("Reverse", async () => {
                  if (!(await confirmAction("Reverse entry", "This adds a reversing entry and keeps history intact.", "Reverse"))) return;
                  try { await reverse(o.id); toast("Reversed."); await refresh(); } catch (e) { toast(e.message, "error"); }
                })
                : h("span")
            )
          );
          return row;
        }));
      };
      search.oninput = drawOps;
      kind.onchange = drawOps;
      drawOps();

      const sections = [
        ["Accounts & Balances", accountCards],
        ["Goals & Budgets", planSection(data, refresh)],
        ["Debts", debtSection(data, refresh)],
        ["Reports", reportSection(data)],
        ["Activity Log", h("div", { className: "panel" }, h("div", { className: "row" }, labeled(search, "Search"), labeled(kind, "Type")), list)]
      ].map(([title, el]) => h("details", { className: "card", open: title === "Accounts & Balances" || title === "Activity Log" },
        h("summary", { className: "row" }, h("strong", { textContent: title })), h("div", { className: "stack", style: "padding-bottom:16px" }, el)));

      body.replaceChildren(hero, summaryGrid, slideTriggers, actions, ...sections);
    }
    refresh().catch((e) => body.replaceChildren(h("p", { className: "warning", textContent: `Storage error: ${e.message}` })));
    return view("Finance", body);
  }
};
