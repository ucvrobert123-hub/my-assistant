import { run } from "../core/db/client.js";
import { parseAmount, BASE_CURRENCY, isCurrency } from "./money.js";
import { emit } from "../core/events.js";

const READ = ["savings_goals", "savings_allocations", "budgets", "debts", "debt_entries", "categories", "accounts", "operations", "ledger_transactions"];
const ALL = [...READ, "audit_log"];
const TYPES = ["income", "expense", "transfer", "conversion", "cash_adjustment", "debt_payment", "debt_receipt", "debt_adjustment", "savings_earmark"];
const now = () => new Date().toISOString();

export const load = () => run(READ, "readonly", (tx, done) => {
  const data = {};
  let left = READ.length;
  for (const n of READ) {
    tx.objectStore(n).getAll().onsuccess = (e) => {
      data[n] = e.target.result;
      if (--left === 0) done(data);
    };
  }
});

function write(tx, id, type, rows, extra = {}) {
  const createdAt = now();
  tx.objectStore("operations").add({ id, type, createdAt, occurredOn: new Date().toLocaleDateString("en-CA"), ...extra });
  for (const r of rows) tx.objectStore("ledger_transactions").add({ id: crypto.randomUUID(), operationId: id, type, ...r });
  tx.objectStore("audit_log").add({ id: crypto.randomUUID(), operationId: id, action: type, createdAt });
}
const once = (p) => p.catch((e) => { if (e?.name !== "ConstraintError") throw e; });

export async function openAccount(id, { name, amount, opening, currency = BASE_CURRENCY, type = "checking" }) {
  if (!name?.trim()) throw new Error("Enter an account name.");
  if (!isCurrency(currency)) throw new Error("Choose EUR or RON.");
  const raw = String(amount ?? opening ?? "").trim();
  const amountMinor = raw ? parseAmount(raw) : 0;
  return once(run(ALL, "readwrite", (tx) => {
    tx.objectStore("accounts").add({ id, name: name.trim(), currency, type, createdAt: now() });
    write(tx, id, "opening_cash", [{ accountId: id, amountMinor, currency }]);
  }));
}

export async function post(id, { accountId, type, kind, amount, description, categoryId }) {
  type = type || kind;
  if (type !== "income" && type !== "expense") throw new Error("Choose income or expense.");
  const value = parseAmount(amount);
  if (value === 0) throw new Error("Amount must be above zero.");
  return once(run(ALL, "readwrite", (tx, done, fail) => {
    tx.objectStore("accounts").get(accountId).onsuccess = (e) => {
      const account = e.target.result;
      if (!account) return fail(new Error("Account not found."));
      const save = () => write(tx, id, type, [{ accountId, amountMinor: type === "income" ? value : -value, currency: account.currency }],
        { description: String(description || "").trim(), ...(categoryId && { categoryId }) });
      if (!categoryId) return save();
      tx.objectStore("categories").get(categoryId).onsuccess = (ev) => {
        if (ev.target.result?.kind !== type) return fail(new Error("The category does not match the entry type."));
        save();
      };
    };
  })).then((result) => { emit("finance.transaction.created", { id, type }); return result; });
}

export function reverse(targetId) {
  return run([...ALL, "shopping_items"], "readwrite", (tx, done, fail) => {
    tx.objectStore("operations").get(targetId).onsuccess = (e) => {
      const target = e.target.result;
      if (!TYPES.includes(target?.type)) return fail(new Error("This entry cannot be reversed."));
      tx.objectStore("ledger_transactions").index("by_operationId").getAll(targetId).onsuccess = (ev) => {
        tx.objectStore("savings_allocations").getAll().onsuccess = (sv) => {
          const saved = sv.target.result.filter((r) => r.operationId === targetId);
          if (saved.some((r) => goalTotal(sv.target.result, r.goalId) - BigInt(r.amountMinor) < 0n)) return fail(new Error("Reverse later withdrawals from this goal first."));
          tx.objectStore("debt_entries").getAll().onsuccess = (d) => {
            const mine = d.target.result.filter((r) => r.operationId === targetId);
            if (mine.some((r) => remaining(d.target.result, r.debtId) - BigInt(r.deltaMinor) < 0n)) return fail(new Error("Reversing this would make the debt negative. Reverse later payments first."));
            const id = crypto.randomUUID();
            tx.objectStore("shopping_items").getAll().onsuccess = (it) => {
              for (const item of it.target.result) if (item.linkedTransactionId === targetId) tx.objectStore("shopping_items").put({ ...item, linkedTransactionId: null, purchased: false });
            };
            write(tx, id, "reversal", ev.target.result.map((r) => ({ accountId: r.accountId, amountMinor: -r.amountMinor, currency: r.currency })),
              { reversesOperationId: targetId, occurredOn: target.occurredOn });
            for (const r of mine) addDebtEntry(tx, id, r.debtId, -r.deltaMinor, r.currency);
            for (const r of saved) addAllocation(tx, id, r.goalId, -r.amountMinor, r.currency);
          };
        };
      };
    };
  }).then((result) => { emit("finance.transaction.created", { id: targetId, type: "reversal" }); return result; });
}

export const remaining = (entries, debtId) => entries.reduce((s, r) => (r.debtId === debtId ? s + BigInt(r.deltaMinor) : s), 0n);
const addDebtEntry = (tx, operationId, debtId, deltaMinor, currency) =>
  tx.objectStore("debt_entries").add({ id: crypto.randomUUID(), operationId, debtId, deltaMinor, currency });

export async function openDebt(id, { name, direction, amount, currency = BASE_CURRENCY }) {
  const value = parseAmount(amount);
  if (!name.trim() || !value) throw new Error("Enter a name and an amount above zero.");
  if (!isCurrency(currency)) throw new Error("Choose EUR or RON.");
  return once(run(ALL, "readwrite", (tx) => {
    tx.objectStore("debts").add({ id, name: name.trim(), direction, currency, createdAt: now() });
    write(tx, id, "opening_debt", []);
    addDebtEntry(tx, id, id, value, currency);
  })).then((result) => { emit("finance.debt.updated", { id }); return result; });
}

export async function changeDebt(id, { debtId, accountId, amount, reason }) {
  const text = amount.trim(), value = parseAmount(text.replace(/^-/, ""));
  const delta = accountId ? -value : text.startsWith("-") ? -value : value;
  if (!value || (accountId && text.startsWith("-"))) throw new Error("Enter a valid amount.");
  if (!accountId && !reason?.trim()) throw new Error("An adjustment needs a reason.");
  return once(run(ALL, "readwrite", (tx, done, fail) => {
    tx.objectStore("debts").get(debtId).onsuccess = (e) => {
      const debt = e.target.result;
      tx.objectStore("debt_entries").getAll().onsuccess = (d) => {
        if (remaining(d.target.result, debtId) + BigInt(delta) < 0n) return fail(new Error("That is more than the remaining debt."));
        const record = (rows, type) => {
          write(tx, id, type, rows, { description: reason?.trim() || debt.name });
          addDebtEntry(tx, id, debtId, delta, debt.currency);
        };
        if (!accountId) return record([], "debt_adjustment");
        tx.objectStore("accounts").get(accountId).onsuccess = (a) => {
          if (a.target.result?.currency !== debt.currency) return fail(new Error(`Choose an account in ${debt.currency}.`));
          const owe = debt.direction === "payable";
          record([{ accountId, amountMinor: owe ? -value : value, currency: debt.currency }], owe ? "debt_payment" : "debt_receipt");
        };
      };
    };
  })).then((result) => { emit("finance.debt.updated", { id: debtId }); return result; });
}

export const balance = (rows, accountId) =>
  rows.reduce((sum, r) => (r.accountId === accountId ? sum + BigInt(r.amountMinor) : sum), 0n);

export async function addCategory(id, { name, kind }) {
  if (!name.trim()) throw new Error("Enter a category name.");
  if (kind !== "income" && kind !== "expense") throw new Error("Choose income or expense.");
  return once(run(["categories"], "readwrite", (tx) => { tx.objectStore("categories").add({ id, name: name.trim(), kind }); }));
}

export async function move(id, type, payload) {
  if (type && typeof type === "object") { payload = type; type = null; }
  const from = payload.from ?? payload.fromId;
  const to = payload.to ?? payload.toId;
  const { amount, received } = payload;
  return once(run(ALL, "readwrite", (tx, done, fail) => {
    tx.objectStore("accounts").getAll().onsuccess = (e) => {
      const a = e.target.result.find((x) => x.id === from), b = e.target.result.find((x) => x.id === to);
      if (!a || !b) return fail(new Error("Account not found."));
      const resolved = type || (a.currency === b.currency ? "transfer" : "conversion");
      const sent = parseAmount(amount);
      const got = resolved === "conversion" ? parseAmount(received) : sent;
      if (!sent || !got) return fail(new Error("Amounts must be above zero."));
      if (from === to) return fail(new Error("Choose two different accounts."));
      if ((a.currency === b.currency) !== (resolved === "transfer")) return fail(new Error(resolved === "transfer" ? "Transfers need the same currency." : "Conversion needs two different currencies."));
      type = resolved;
      write(tx, id, type, [{ accountId: from, amountMinor: -sent, currency: a.currency }, { accountId: to, amountMinor: got, currency: b.currency }],
        type === "conversion" ? { rateNumerator: got, rateDenominator: sent } : payload.description ? { description: String(payload.description).trim() } : {});
    };
  })).then((result) => { emit("finance.transaction.created", { id, type: type || "transfer" }); return result; });
}

export async function adjust(id, { accountId, amount, reason }) {
  const text = amount.trim(), value = parseAmount(text.replace(/^-/, "")) * (text.startsWith("-") ? -1 : 1);
  if (!value || !reason.trim()) throw new Error("Enter a non-zero amount and a reason.");
  return once(run(ALL, "readwrite", (tx, done, fail) => {
    tx.objectStore("accounts").get(accountId).onsuccess = (e) => {
      if (!e.target.result) return fail(new Error("Account not found."));
      write(tx, id, "cash_adjustment", [{ accountId, amountMinor: value, currency: e.target.result.currency }], { description: reason.trim() });
    };
  })).then((result) => { emit("finance.transaction.created", { id, type: "cash_adjustment" }); return result; });
}

export const goalTotal = (rows, goalId) => rows.reduce((s, r) => (r.goalId === goalId ? s + BigInt(r.amountMinor) : s), 0n);
const addAllocation = (tx, operationId, goalId, amountMinor, currency) =>
  tx.objectStore("savings_allocations").add({ id: crypto.randomUUID(), operationId, goalId, amountMinor, currency });

export async function addGoal(id, { name, amount, kind = "goal", currency = BASE_CURRENCY }) {
  const targetMinor = kind === "general" ? 0 : parseAmount(amount);
  if (!name.trim() || (kind !== "general" && !targetMinor)) throw new Error("Enter a name and a target above zero.");
  if (!isCurrency(currency)) throw new Error("Choose EUR or RON.");
  return once(run(["savings_goals"], "readwrite", (tx) => {
    tx.objectStore("savings_goals").add({ id, name: name.trim(), kind, currency, targetMinor, createdAt: now() });
  })).then((result) => { emit("goal.updated", { id }); return result; });
}

export async function allocate(id, { goalId, direction, amount }) {
  const value = parseAmount(amount) * (direction === "withdraw" ? -1 : 1);
  if (!value) throw new Error("Amount must be above zero.");
  return once(run(ALL, "readwrite", (tx, done, fail) => {
    const data = {};
    const names = ["accounts", "ledger_transactions", "savings_allocations", "savings_goals"];
    let left = names.length;
    for (const n of names) tx.objectStore(n).getAll().onsuccess = (e) => {
      data[n] = e.target.result;
      if (--left) return;
      const goal = data.savings_goals.find((g) => g.id === goalId);
      if (goalTotal(data.savings_allocations, goalId) + BigInt(value) < 0n) return fail(new Error("The goal does not hold that much."));
      if (value > 0 && BigInt(value) > available(data, goal.currency)) return fail(new Error(`Not enough unallocated ${goal.currency}.`));
      write(tx, id, "savings_earmark", [], { description: goal.name });
      addAllocation(tx, id, goalId, value, goal.currency);
    };
  })).then((result) => { emit("goal.updated", { id: goalId }); return result; });
}

export const available = (data, currency = BASE_CURRENCY) =>
  data.accounts.filter((a) => a.currency === currency).reduce((s, a) => s + balance(data.ledger_transactions, a.id), 0n) -
  data.savings_allocations.reduce((s, r) => (r.currency === currency ? s + BigInt(r.amountMinor) : s), 0n);

export async function addBudget(id, { period, categoryId, amount, currency = BASE_CURRENCY }) {
  const amountMinor = parseAmount(amount);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || !categoryId || !amountMinor) throw new Error("Choose a month, a category and an amount.");
  if (!isCurrency(currency)) throw new Error("Choose EUR or RON.");
  return once(run(["budgets"], "readwrite", (tx, done, fail) => {
    const store = tx.objectStore("budgets");
    store.getAll().onsuccess = (e) => {
      if (e.target.result.some((b) => b.period === period && b.categoryId === categoryId && b.currency === currency)) return fail(new Error("That budget already exists."));
      store.add({ id, period, categoryId, currency, amountMinor, createdAt: now() });
    };
  })).then((result) => { emit("finance.budget.updated", { id }); return result; });
}

export function spent({ operations, ledger_transactions: rows }, budget) {
  const byId = new Map(operations.map((o) => [o.id, o]));
  return rows.reduce((sum, r) => {
    const op = byId.get(r.operationId);
    if (!op) return sum;
    const source = op.type === "reversal" ? byId.get(op.reversesOperationId) : op;
    const counts = source?.type === "expense" && source.categoryId === budget.categoryId && r.currency === budget.currency && op.occurredOn.startsWith(budget.period);
    return counts ? sum - BigInt(r.amountMinor) : sum;
  }, 0n);
}

export function monthly(data, month, currency = BASE_CURRENCY) {
  const [y, m] = String(month).split("-").map(Number);
  const lastDay = (y && m) ? new Date(y, m, 0).getDate() : 31;
  return between(data, `${month}-01`, `${month}-${String(lastDay).padStart(2, "0")}`, currency);
}
export function between({ operations, ledger_transactions: rows }, from, to, currency = BASE_CURRENCY) {
  const byId = new Map(operations.map((o) => [o.id, o]));
  const out = { income: 0n, expense: 0n, flow: 0n, byCategory: new Map() };
  for (const r of rows) {
    const op = byId.get(r.operationId);
    if (!op) continue;
    const source = op.type === "reversal" ? byId.get(op.reversesOperationId) : op;
    if (!source || r.currency !== currency || op.occurredOn < from || op.occurredOn > to || ["opening_cash", "transfer", "conversion"].includes(source.type)) continue;
    const v = BigInt(r.amountMinor);
    out.flow += v;
    if (source.type === "income") out.income += v;
    if (source.type === "expense") {
      out.expense -= v;
      out.byCategory.set(source.categoryId || "", (out.byCategory.get(source.categoryId || "") || 0n) - v);
    }
  }
  return out;
}

export async function checkout(id, { accountId, ...prices }) {
  const lines = Object.entries(prices).map(([itemId, text]) => ({ itemId, totalMinor: parseAmount(text) }));
  const total = lines.reduce((s, l) => s + BigInt(l.totalMinor), 0n);
  if (!total || total > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("Enter the price of each item.");
  return once(run([...ALL, "shopping_items", "shopping_checkouts", "shopping_checkout_lines"], "readwrite", (tx, done, fail) => {
    tx.objectStore("accounts").get(accountId).onsuccess = (e) => {
      const account = e.target.result;
      if (!account) return fail(new Error("Account not found."));
      write(tx, id, "expense", [{ accountId, amountMinor: -Number(total), currency: account.currency }], { description: "Shopping" });
      tx.objectStore("shopping_checkouts").add({ id, accountId, currency: account.currency, totalMinor: Number(total), createdAt: now() });
      for (const line of lines) tx.objectStore("shopping_items").get(line.itemId).onsuccess = (ev) => {
        const item = ev.target.result;
        if (!item || item.linkedTransactionId) return fail(new Error("An item was already recorded."));
        tx.objectStore("shopping_checkout_lines").add({ id: crypto.randomUUID(), checkoutId: id, name: item.name, quantity: item.quantity, totalMinor: line.totalMinor });
        tx.objectStore("shopping_items").put({ ...item, linkedTransactionId: id });
      };
    };
  })).then((result) => { emit("shopping.checkout.created", { id }); emit("finance.transaction.created", { id, type: "expense" }); return result; });
}

export async function distribute(id, { accountId, income, parts }) {
  const received = income ? parseAmount(income) : 0;
  const planned = parts.reduce((s, p) => s + BigInt(p.value), 0n);
  if (!planned) throw new Error("Assign an amount to at least one destination.");
  if (received && planned > BigInt(received)) throw new Error("You assigned more than the income.");
  return once(run(ALL, "readwrite", (tx, done, fail) => {
    const names = ["accounts", "ledger_transactions", "savings_allocations", "savings_goals", "debts", "debt_entries"], data = {};
    let left = names.length;
    for (const n of names) tx.objectStore(n).getAll().onsuccess = (e) => {
      data[n] = e.target.result;
      if (--left) return;
      const account = data.accounts.find((a) => a.id === accountId);
      if (!account) return fail(new Error("Account not found."));
      const { currency } = account;
      if (BigInt(received) + available(data, currency) < planned) return fail(new Error(`Not enough unallocated ${currency}.`));
      if (received) write(tx, id, "income", [{ accountId, amountMinor: received, currency }], { description: "Income", batchId: id });
      parts.forEach((p, i) => {
        const opId = `${id}:${i}`;
        const target = (p.type === "goal" ? data.savings_goals : data.debts).find((x) => x.id === p.targetId);
        if (!target || target.currency !== currency) return fail(new Error(`Currency mismatch: ${target?.name || "target"} is not in ${currency}.`));
        if (p.type === "goal") {
          write(tx, opId, "savings_earmark", [], { description: target.name, batchId: id });
          return addAllocation(tx, opId, target.id, p.value, currency);
        }
        if (remaining(data.debt_entries, target.id) < BigInt(p.value)) return fail(new Error(`${target.name}: more than the remaining debt.`));
        write(tx, opId, "debt_payment", [{ accountId, amountMinor: -p.value, currency }], { description: target.name, batchId: id });
        addDebtEntry(tx, opId, target.id, -p.value, currency);
      });
    };
  })).then((result) => { emit("finance.transaction.created", { id, type: "distribute" }); return result; });
}
