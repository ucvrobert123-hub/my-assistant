import { h, view } from "./shared.js";
import { input, select, formSheet, labeled } from "../components/forms.js";
import { distributeButton } from "./distribute.js";
import { planSection } from "./planSection.js";
import { reportSection } from "./reportSection.js";
import { debtSection } from "./debtSection.js";
import { confirmAction, toast, openMenu } from "../components/overlay.js";
import { present } from "../components/presentation.js";
import { debtSlides, emergencyFundSlides, savingsSlides, budgetSlides, financeOverviewSlides } from "./financeSlides.js";
import { load, openAccount, post, reverse, correct, balance, move, adjust, addCategory, monthly, updateAccount, archiveAccount, activeAccounts, available } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";
import { heroCard, loadingState } from "../components/kit_signature.js";
import { bindLive } from "../../core/live.js";
import { bindSearchOpen, peekSearchOpen, takeSearchOpen } from "../../search/pending.js";
import { foldText, matchesWords } from "../../progress/store.js";
import { insightsPanel } from "./moneyInsights.js";
import { openMoneyForm } from "../shell.js";
import { financePlanSection } from "./financePlanSection.js";
import { all } from "../../health/records.js";
import { monthEnd, formatDay } from "../../progress/dates.js";

const button = (text, onclick, cls = "btn") => h("button", { type: "button", className: cls, textContent: text, onclick });
const TYPES = [["checking", "Checking"], ["savings", "Savings"], ["cash", "Cash"], ["card", "Card"]];

const ACTIVITY_PAGE = 100;

/** Ledger rows grouped by operation, so each activity row costs one lookup instead of a full scan. */
function activityIndex(data) {
  const rowsByOp = new Map();
  const rowsByAccount = new Map();
  for (const r of data.ledger_transactions) {
    const list = rowsByOp.get(r.operationId);
    if (list) list.push(r); else rowsByOp.set(r.operationId, [r]);
    const own = rowsByAccount.get(r.accountId);
    if (own) own.push(r); else rowsByAccount.set(r.accountId, [r]);
  }
  const opsById = new Map(data.operations.map((o) => [o.id, o]));
  const accountNames = new Map(data.accounts.map((a) => [a.id, a.name]));
  const reversed = new Set(data.operations.map((o) => o.reversesOperationId).filter(Boolean));
  const amount = (op) => {
    const rows = rowsByOp.get(op.id);
    if (!rows?.length) return null;
    const total = rows.reduce((s, r) => s + BigInt(r.amountMinor), 0n);
    return { total, currency: rows[0].currency, account: accountNames.get(rows[0].accountId) || "Account" };
  };
  return { amount, reversed, rowsByAccount, opsById };
}

export const financeView = {
  id: "finance", label: "Money", title: "Money — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, loadingState("Loading money…"));
    async function refresh() {
      const data = await load();
      data.meta = await all("meta");
      const index = activityIndex(data);
      const today = new Date().toLocaleDateString("en-CA");
      const month = today.slice(0, 7);
      const live = activeAccounts(data.accounts);
      const eurAccounts = live.filter((a) => a.currency === BASE_CURRENCY);
      const historical = data.accounts.filter((a) => a.currency !== BASE_CURRENCY);
      const total = eurAccounts.reduce((s, a) => s + balance(data.ledger_transactions, a.id), 0n);
      const free = available(data, BASE_CURRENCY);
      const allocated = total - free;
      const flow = monthly(data, month, BASE_CURRENCY);

      const addAccount = () => formSheet("Add account", [
        input("name", "Account name"),
        select("type", "Type", TYPES),
        input("opening", "Opening balance in EUR, optional", "decimal")
      ], openAccount, refresh);
      const addCategoryForm = () => formSheet("Add category", [
        input("name", "Category name"),
        select("kind", "Kind", [["expense", "Expense"], ["income", "Income"]])
      ], addCategory, refresh);

      const slides = [
        ["Month overview", () => present("Month overview", financeOverviewSlides(data))],
        ["Debts slides", () => present("Debts Presentation", debtSlides(data))],
        ["Emergency fund slides", () => present("Emergency Fund Presentation", emergencyFundSlides(data))],
        ["Savings slides", () => present("Savings Presentation", savingsSlides(data))],
        ["Budgets slides", () => present(`Budgets Presentation (${month})`, budgetSlides(data, month))]
      ];
      const monthFrom = `${month}-01`;
      const monthTo = monthEnd(monthFrom);
      const hero = heroCard({
        eyebrow: `Full month · ${formatDay(monthFrom)} – ${formatDay(monthTo)}`,
        title: "Available to spend",
        value: eurAccounts.length ? formatAmount(free, BASE_CURRENCY) : "No balance yet",
        subtitle: eurAccounts.length
          ? `EUR available ${formatAmount(free, BASE_CURRENCY)} · balance ${formatAmount(total, BASE_CURRENCY)} · ${formatAmount(allocated, BASE_CURRENCY)} set aside for savings · ${eurAccounts.length} active account${eurAccounts.length === 1 ? "" : "s"}`
          : "Add a EUR account to begin.",
        meta: [
          ["Income, full month", formatAmount(flow.income, BASE_CURRENCY)],
          ["Expenses, full month", formatAmount(flow.expense, BASE_CURRENCY)],
          ["Debt repayments", formatAmount(flow.debtPaid, BASE_CURRENCY)],
          ["Net cash flow", formatAmount(flow.flow, BASE_CURRENCY)]
        ],
        actions: eurAccounts.length ? [
          button("Record expense", () => openMoneyForm("expense"), "btn btn--primary"),
          button("Record income", () => openMoneyForm("income")),
          button("Slides and reports", () => openMenu("Slides and reports", slides)),
          button("Manage", () => openMenu("Manage money", [
            ["Add account", addAccount],
            ["Add category", addCategoryForm],
            ["Allocate income (EUR)", () => distributeButton(data, refresh).click()]
          ]))
        ] : [button("Add account", addAccount, "btn btn--primary"), button("Add category", addCategoryForm)]
      });

      const accountCards = data.accounts.length
        ? h("div", { className: "bento-grid" }, ...data.accounts.map((a) => {
            const bal = balance(data.ledger_transactions, a.id);
            const peers = live.filter((x) => x.id !== a.id && x.currency === a.currency);
            const writable = !a.archived && a.currency === BASE_CURRENCY;
            const record = () => formSheet(`Record (${a.name})`, [
              select("kind", "Type", [["expense", "Expense"], ["income", "Income"]]),
              input("amount", "Amount in EUR", "decimal"),
              select("categoryId", "Category", [["", "Uncategorized"], ...data.categories.map((c) => [c.id, `${c.name} (${c.kind || "unset"})`])]),
              input("description", "Note, optional"),
              h("input", { type: "date", name: "occurredOn", className: "field", ariaLabel: "Date", value: new Date().toLocaleDateString("en-CA") })
            ], (id, d) => post(id, { ...d, accountId: a.id }), refresh);
            const transfer = () => formSheet(`Transfer from ${a.name}`, [
              select("toId", "To account", peers.map((x) => [x.id, x.name])),
              input("amount", "Amount in EUR", "decimal"),
              input("description", "Note, optional")
            ], (id, d) => move(id, { ...d, fromId: a.id }), refresh);
            const adjustBal = () => formSheet(`Adjust ${a.name}`, [
              input("amount", "Adjustment in EUR, use minus to reduce", "decimal"),
              input("reason", "Reason")
            ], (id, d) => adjust(id, { ...d, accountId: a.id }), refresh);
            const edit = () => {
              const name = input("name", "Account name");
              const type = select("type", "Type", TYPES);
              name.value = a.name;
              if (a.type) type.value = a.type;
              formSheet("Edit account", [name, type], (_, d) => updateAccount(a.id, { ...d, updatedAt: a.updatedAt || "" }), refresh);
            };
            const history = (index.rowsByAccount.get(a.id) || [])
              .map((r) => ({ r, op: index.opsById.get(r.operationId) }))
              .filter((x) => x.op)
              .sort((x, y) => (x.op.createdAt < y.op.createdAt ? 1 : x.op.createdAt > y.op.createdAt ? -1 : 0))
              .slice(0, 8);
            return h("div", { className: "panel", "data-search-record": `account:${a.id}` },
              h("div", { className: "row" }, h("strong", { textContent: a.name }), h("span", { className: "badge-domain", textContent: `${a.currency}${a.type ? ` · ${a.type}` : ""}${a.archived ? " · archived" : ""}` })),
              writable ? h("button", { type: "button", className: "btn", hidden: true, "data-search-edit": `account:${a.id}`, onclick: edit }) : null,
              h("span", { className: "kpi-value", textContent: formatAmount(bal, a.currency) }),
              a.currency !== BASE_CURRENCY ? h("p", { className: "warning", textContent: `Historical ${a.currency} account. Original values are preserved. New transactions use EUR.` }) : null,
              h("div", { className: "row" },
                writable ? button("Record", record) : null,
                writable && peers.length ? button("Transfer", transfer) : null,
                button("Actions", () => openMenu(a.name, [
                  ...(writable ? [["Record income or expense", record]] : []),
                  ...(writable && peers.length ? [["Transfer", transfer]] : []),
                  ...(writable ? [["Adjust balance", adjustBal], ["Edit account", edit]] : []),
                  ...(writable ? [["Archive account", async () => {
                    if (!(await confirmAction("Archive account", "The account must have a zero balance. History stays available.", "Archive"))) return;
                    try { await archiveAccount(a.id, true, a); toast("Account archived."); await refresh(); }
                    catch (e) { toast(e.message, "error"); }
                  }]] : []),
                  ...(a.archived ? [["Restore account", async () => { await archiveAccount(a.id, false, a); toast("Account restored."); await refresh(); }]] : [])
                ]))
              ),
              history.length ? h("div", { className: "stack" }, ...history.map(({ r, op }) =>
                h("div", { className: "row" }, h("span", { className: "kpi-sub", textContent: `${op.occurredOn} · ${op.type.replaceAll("_", " ")}` }), h("strong", { textContent: formatAmount(r.amountMinor, r.currency) }))
              )) : h("p", { className: "kpi-sub", textContent: "No ledger activity yet. A zero opening balance is valid." })
            );
          }))
        : h("div", { className: "empty-state", textContent: "No accounts yet. Add a EUR account to begin tracking." });

      const search = input("search", "Search transactions");
      const kind = select("kind", "Type", [["all", "All types"], ["income", "Income"], ["expense", "Expense"], ["transfer", "Transfer"], ["debt_payment", "Debt repayment"], ["savings_earmark", "Savings"], ["cash_adjustment", "Adjustment"]]);
      const list = h("div", { className: "stack" });
      const newestFirst = [...data.operations].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
      // Long histories draw in pages; a search result further back opens with enough rows to show it.
      const wanted = peekSearchOpen();
      const wantedRepayment = wanted?.kind === "repayment"
        ? data.debt_entries.find((row) => row.id === wanted.id) || data.debt_entries.find((row) => row.operationId === wanted.id)
        : null;
      const wantedOpId = wanted?.kind === "repayment" ? (wantedRepayment?.operationId || wanted.id) : wanted?.id;
      const wantedAt = wanted && (wanted.kind === "transaction" || wanted.kind === "repayment") ? newestFirst.findIndex((o) => o.id === wantedOpId) : -1;
      let shown = Math.max(ACTIVITY_PAGE, wantedAt + 1);
      const drawOps = () => {
        const q = foldText(search.value.trim());
        const matching = newestFirst.filter((o) => {
          return (!q || matchesWords(`${o.occurredOn} ${o.description || ""} ${o.type}`, q)) && (kind.value === "all" || o.type === kind.value);
        });
        if (!matching.length) {
          list.replaceChildren(h("p", { className: "empty-state", textContent: data.operations.length ? "No transactions match this filter." : "No transactions recorded yet." }));
          return;
        }
        const ops = matching.slice(0, shown);
        const more = matching.length - ops.length;
        const footer = more ? h("div", { className: "row activity-more" },
          h("span", { className: "kpi-sub", textContent: `Showing ${ops.length} of ${matching.length} transactions.` }),
          button(`Show ${Math.min(ACTIVITY_PAGE, more)} more`, () => { shown += ACTIVITY_PAGE; drawOps(); })) : null;
        list.replaceChildren(...ops.map((o) => {
          const money = index.amount(o);
          const amountClass = !money ? "amount--neutral" : money.total > 0n ? "amount--in" : money.total < 0n ? "amount--out" : "amount--neutral";
          const row = h("div", { className: "txn", "data-search-record": `transaction:${o.id}` },
            h("div", { className: "stack-xs" },
              h("strong", { textContent: o.description || o.type.replaceAll("_", " ") }),
              h("div", { className: "txn__meta" }, h("span", { textContent: o.occurredOn }), h("span", { textContent: o.type.replaceAll("_", " ") }), money ? h("span", { textContent: money.account }) : null)
            ),
            h("div", { className: "stack-xs" },
              money ? h("span", { className: `txn__amount ${amountClass}`, textContent: formatAmount(money.total, money.currency) }) : h("span"),
              o.type !== "reversal" && o.type !== "opening_cash" && o.type !== "opening_debt" && !index.reversed.has(o.id)
                ? h("div", { className: "row" },
                  (o.type === "income" || o.type === "expense") && o.description !== "Shopping" ? button("Correct", () => {
                    const abs = money ? (money.total < 0n ? -money.total : money.total) : 0n;
                    const amount = input("amount", "Amount in EUR", "decimal");
                    amount.value = `${abs / 100n}.${String(abs % 100n).padStart(2, "0")}`;
                    const kind = select("kind", "Type", [["expense", "Expense"], ["income", "Income"]]);
                    kind.value = o.type;
                    const categoryId = select("categoryId", "Category", [["", "Uncategorized"], ...data.categories.map((c) => [c.id, `${c.name} (${c.kind || "unset"})`])]);
                    if (o.categoryId) categoryId.value = o.categoryId;
                    kind.onchange = () => {
                      const cat = data.categories.find((c) => c.id === categoryId.value);
                      if (cat && cat.kind && cat.kind !== kind.value) categoryId.value = "";
                    };
                    const description = input("description", "Note, optional");
                    description.value = o.description || "";
                    const occurredOn = h("input", { type: "date", name: "occurredOn", className: "field", ariaLabel: "Date", value: o.occurredOn });
                    formSheet("Correct entry", [kind, amount, categoryId, description, occurredOn], (_, d) => correct(o.id, d), refresh);
                  }) : null,
                  button("Reverse", async () => {
                    if (!(await confirmAction("Reverse entry", "This adds a reversing entry and keeps history intact.", "Reverse"))) return;
                    try { await reverse(o.id); toast("Reversed."); await refresh(); } catch (e) { toast(e.message, "error"); }
                  })
                )
                : h("span")
            )
          );
          return row;
        }), ...(footer ? [footer] : []));
      };
      search.oninput = () => { shown = ACTIVITY_PAGE; drawOps(); };
      kind.onchange = () => { shown = ACTIVITY_PAGE; drawOps(); };
      drawOps();

      const hasDebts = data.debts.some((d) => !d.archived);
      const sections = [
        ["Accounts & Balances", accountCards, true],
        ["Goals & Budgets", planSection(data, refresh), true],
        ["Financial planning", financePlanSection(data, refresh), true],
        ["Activity Log", h("div", { className: "panel" }, h("div", { className: "row" }, labeled(search, "Search"), labeled(kind, "Type")), list), true],
        ["Debts", debtSection(data, refresh), hasDebts],
        ["Reports", reportSection(data), false]
      ].map(([title, el, open]) => h("details", { className: "card", "data-finance-section": title, open },
        h("summary", { className: "row" }, h("strong", { textContent: title })), h("div", { className: "stack card-body" }, el)));

      const notes = historical.length
        ? [h("p", { className: "warning", textContent: `${historical.length} historical non-EUR account${historical.length === 1 ? "" : "s"} preserved. New activity uses EUR only.` })]
        : [];
      body.replaceChildren(...[hero, eurAccounts.length ? insightsPanel(data, today) : null, ...notes, ...sections].filter(Boolean));
      const pending = takeSearchOpen(["account", "transaction", "savings", "budget", "debt", "repayment", "plan"]);
      if (pending) {
        const sectionTitle = pending.kind === "account" ? "Accounts & Balances"
          : pending.kind === "transaction" ? "Activity Log"
          : pending.kind === "debt" || pending.kind === "repayment" ? "Debts"
          : pending.kind === "plan" ? "Financial planning"
          : "Goals & Budgets";
        const section = body.querySelector(`[data-finance-section="${sectionTitle}"]`);
        if (section) section.open = true;
        const repayment = pending.kind === "repayment"
          ? data.debt_entries.find((row) => row.id === pending.id) || data.debt_entries.find((row) => row.operationId === pending.id)
          : null;
        if (repayment) {
          const debtCard = body.querySelector(`[data-search-record="debt:${repayment.debtId}"]`);
          if (debtCard?.tagName === "DETAILS") debtCard.open = true;
        }
        const record = body.querySelector(`[data-search-record="${pending.kind}:${pending.id}"]`)
          || (repayment ? body.querySelector(`[data-search-record="repayment:${repayment.id}"]`) : null);
        if (record?.tagName === "DETAILS") record.open = true;
        if (["account", "savings", "budget", "debt"].includes(pending.kind)) {
          body.querySelector(`[data-search-edit="${pending.kind}:${pending.id}"]`)?.click();
        } else {
          const highlight = () => {
            const target = body.querySelector(`[data-search-record="${pending.kind}:${pending.id}"]`)
              || (repayment ? body.querySelector(`[data-search-record="repayment:${repayment.id}"]`) : null)
              || (pending.kind === "repayment" ? body.querySelector(`[data-search-record="transaction:${repayment?.operationId || pending.id}"]`) : null);
            if (!target && pending.kind === "repayment") {
              const activity = body.querySelector('[data-finance-section="Activity Log"]');
              if (activity) activity.open = true;
            }
            const shown = target || (pending.kind === "repayment" ? body.querySelector(`[data-search-record="transaction:${repayment?.operationId || pending.id}"]`) : null);
            shown?.scrollIntoView({ block: "center" });
            shown?.classList.add("is-search-hit");
            return Boolean(shown);
          };
          if (!highlight() && (pending.kind === "plan" || pending.kind === "repayment")) setTimeout(highlight, 80);
        }
      }
    }
    refresh().catch((e) => body.replaceChildren(h("p", { className: "warning", textContent: `Storage error: ${e.message}` })));
    bindLive(body, refresh);
    bindSearchOpen(body, refresh);
    return view("Money", body);
  }
};
