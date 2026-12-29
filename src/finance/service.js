import { run } from "../core/db/client.js";
import { parseAmount, BASE_CURRENCY, isCurrency, isKnownCurrency } from "./money.js";
import { emit } from "../core/events.js";
import { assertCurrent, stamp } from "../core/db/revision.js";
import { foldText } from "../progress/store.js";

const READ = ["savings_goals", "savings_allocations", "budgets", "debts", "debt_entries", "categories", "accounts", "operations", "ledger_transactions"];
const ALL = [...READ, "audit_log"];
const TYPES = ["income", "expense", "transfer", "conversion", "cash_adjustment", "debt_payment", "debt_receipt", "debt_adjustment", "savings_earmark"];
const now = () => new Date().toISOString();
const today = () => new Date().toLocaleDateString("en-CA");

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
  tx.objectStore("operations").add({ id, type, createdAt, occurredOn: extra.occurredOn || today(), ...extra });
  for (const r of rows) tx.objectStore("ledger_transactions").add({ id: crypto.randomUUID(), operationId: id, type, ...r });
  tx.objectStore("audit_log").add({ id: crypto.randomUUID(), operationId: id, action: type, createdAt });
}

function failWrite(error, message) {
  if (error?.name === "ConstraintError") throw new Error(message || "This record already exists.");
  throw error;
}

function requireEur(account, action = "This action") {
  if (!account) throw new Error("Account not found.");
  if (account.archived) throw new Error("This account is archived.");
  if (account.currency !== BASE_CURRENCY) {
    throw new Error(`${action} is available only for EUR accounts. Historical ${account.currency} records are preserved and cannot receive new transactions.`);
  }
  return account;
}

function parsePositive(amount) {
  const value = parseAmount(amount);
  if (!value) throw new Error("Amount must be above zero.");
  return value;
}

export const activeAccounts = (accounts, { includeArchived = false } = {}) =>
  (accounts || []).filter((a) => includeArchived || !a.archived);

export const writableAccounts = (accounts) =>
  activeAccounts(accounts).filter((a) => a.currency === BASE_CURRENCY);

export const remaining = (entries, debtId) => entries.reduce((s, r) => (r.debtId === debtId ? s + BigInt(r.deltaMinor) : s), 0n);

export function debtPrincipal(entries, operations, debtId) {
  const opening = (entries || []).find((e) => e.debtId === debtId && e.operationId === debtId);
  if (opening) return BigInt(opening.deltaMinor);
  const byId = new Map((operations || []).map((o) => [o.id, o]));
  return (entries || []).reduce((sum, e) => {
    if (e.debtId !== debtId) return sum;
    const op = byId.get(e.operationId);
    if (op?.type === "opening_debt") return sum + BigInt(e.deltaMinor);
    return sum;
  }, 0n);
}

export function debtPaid(entries, operations, debtId) {
  const principal = debtPrincipal(entries, operations, debtId);
  const left = remaining(entries, debtId);
  return principal > left ? principal - left : 0n;
}

export async function openAccount(id, { name, amount, opening, currency = BASE_CURRENCY, type = "checking" }) {
  if (!name?.trim()) throw new Error("Enter an account name.");
  if (!isCurrency(currency)) throw new Error("New accounts use EUR only.");
  const raw = String(amount ?? opening ?? "").trim();
  const amountMinor = raw ? parseAmount(raw) : 0;
  try {
    await run(ALL, "readwrite", (tx) => {
      tx.objectStore("accounts").add({ id, name: name.trim(), currency: BASE_CURRENCY, type, archived: false, createdAt: now(), updatedAt: now() });
      write(tx, id, "opening_cash", [{ accountId: id, amountMinor, currency: BASE_CURRENCY }]);
    });
  } catch (error) {
    failWrite(error, "An account with this identifier already exists.");
  }
  emit("finance.account.updated", { id });
}

export async function updateAccount(id, { name, type, updatedAt }) {
  if (!name?.trim()) throw new Error("Enter an account name.");
  const allowed = new Set(["checking", "savings", "cash", "card"]);
  if (type && !allowed.has(type)) throw new Error("Choose a valid account type.");
  await run(["accounts"], "readwrite", (tx, done, fail) => {
    tx.objectStore("accounts").get(id).onsuccess = (e) => {
      try {
        const account = e.target.result;
        if (!account) return fail(new Error("Account not found."));
        if (updatedAt !== undefined) assertCurrent(account, updatedAt, "account");
        tx.objectStore("accounts").put(stamp({ ...account, name: name.trim(), type: type || account.type || "checking" }));
      } catch (error) { fail(error); }
    };
  });
  emit("finance.account.updated", { id });
}

export async function archiveAccount(id, archived = true, loaded) {
  await run(["accounts", "ledger_transactions"], "readwrite", (tx, done, fail) => {
    tx.objectStore("accounts").getAll().onsuccess = (e) => {
      const accounts = e.target.result || [];
      const account = accounts.find((a) => a.id === id);
      if (!account) return fail(new Error("Account not found."));
      try { if (loaded !== undefined) assertCurrent(account, loaded, "account"); }
      catch (error) { return fail(error); }
      if (!archived) {
        tx.objectStore("accounts").put(stamp({ ...account, archived }));
        return;
      }
      tx.objectStore("ledger_transactions").getAll().onsuccess = (led) => {
        const open = accounts.filter((a) => !a.archived && a.id !== id);
        if (!open.length && account.currency === BASE_CURRENCY) return fail(new Error("Keep at least one active EUR account."));
        if (balance(led.target.result || [], id) !== 0n) return fail(new Error("Move or adjust the remaining balance to zero before archiving this account."));
        tx.objectStore("accounts").put(stamp({ ...account, archived }));
      };
    };
  });
  emit("finance.account.updated", { id });
}

function postInTransaction(tx, id, { accountId, type, kind, amount, description, categoryId, occurredOn }, fail) {
  type = type || kind;
  if (type !== "income" && type !== "expense") return fail(new Error("Choose income or expense."));
  let value;
  try {
    value = parsePositive(amount);
  } catch (error) {
    return fail(error);
  }
  if (occurredOn && !/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)) return fail(new Error("Choose a valid date."));
  tx.objectStore("accounts").get(accountId).onsuccess = (e) => {
    try {
      const account = requireEur(e.target.result, "Recording income or expenses");
      const saveEntry = () => write(tx, id, type, [{ accountId, amountMinor: type === "income" ? value : -value, currency: account.currency }],
        { description: String(description || "").trim(), occurredOn: occurredOn || today(), ...(categoryId && { categoryId }) });
      if (!categoryId) return saveEntry();
      tx.objectStore("categories").get(categoryId).onsuccess = (ev) => {
        if (ev.target.result?.kind !== type) return fail(new Error("The category does not match the entry type."));
        saveEntry();
      };
    } catch (error) {
      fail(error);
    }
  };
}

export async function post(id, payload) {
  const type = payload?.type || payload?.kind;
  try {
    await run(ALL, "readwrite", (tx, done, fail) => postInTransaction(tx, id, payload, fail));
  } catch (error) {
    failWrite(error, "This entry was already recorded.");
  }
  emit("finance.transaction.created", { id, type });
}

function reverseInTransaction(tx, targetId, fail, after) {
  tx.objectStore("operations").get(targetId).onsuccess = (e) => {
    const target = e.target.result;
    if (!TYPES.includes(target?.type)) return fail(new Error("This entry cannot be reversed."));
    tx.objectStore("operations").getAll().onsuccess = (ops) => {
      if (ops.target.result.some((o) => o.reversesOperationId === targetId)) return fail(new Error("This entry is already reversed."));
      tx.objectStore("ledger_transactions").index("by_operationId").getAll(targetId).onsuccess = (ev) => {
        tx.objectStore("savings_allocations").getAll().onsuccess = (sv) => {
          const saved = sv.target.result.filter((r) => r.operationId === targetId);
          if (saved.some((r) => goalTotal(sv.target.result, r.goalId) - BigInt(r.amountMinor) < 0n)) return fail(new Error("Reverse later withdrawals from this goal first."));
          tx.objectStore("debt_entries").getAll().onsuccess = (d) => {
            const mine = d.target.result.filter((r) => r.operationId === targetId);
            if (mine.some((r) => remaining(d.target.result, r.debtId) - BigInt(r.deltaMinor) < 0n)) return fail(new Error("Reversing this would make the debt negative. Reverse later payments first."));
            const id = crypto.randomUUID();
            tx.objectStore("shopping_items").getAll().onsuccess = (it) => {
              for (const item of it.target.result) if (item.linkedTransactionId === targetId) {
                tx.objectStore("shopping_items").put({ ...item, linkedTransactionId: null, purchased: false });
              }
            };
            tx.objectStore("shopping_checkouts").get(targetId).onsuccess = (ck) => {
              if (ck.target.result) tx.objectStore("shopping_checkouts").put({ ...ck.target.result, reversed: true, reversedAt: now() });
            };
            write(tx, id, "reversal", ev.target.result.map((r) => ({ accountId: r.accountId, amountMinor: -r.amountMinor, currency: r.currency })),
              { reversesOperationId: targetId, occurredOn: target.occurredOn });
            for (const r of mine) addDebtEntry(tx, id, r.debtId, -r.deltaMinor, r.currency);
            for (const r of saved) addAllocation(tx, id, r.goalId, -r.amountMinor, r.currency);
            after?.(target, ev.target.result);
          };
        };
      };
    };
  };
}

export function reverse(targetId) {
  return run([...ALL, "shopping_items", "shopping_checkouts"], "readwrite", (tx, done, fail) => {
    reverseInTransaction(tx, targetId, fail);
  }).then((result) => {
    emit("finance.transaction.created", { id: targetId, type: "reversal" });
    emit("shopping.checkout.reversed", { id: targetId });
    return result;
  });
}

export async function correct(targetId, { amount, description, categoryId, occurredOn, kind }) {
  parsePositive(amount);
  if (occurredOn && !/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)) throw new Error("Choose a valid date.");
  if (kind && kind !== "income" && kind !== "expense") throw new Error("Choose income or expense.");
  const replacementId = crypto.randomUUID();
  let type = kind;
  try {
    await run([...ALL, "shopping_items", "shopping_checkouts"], "readwrite", (tx, done, fail) => {
      tx.objectStore("operations").get(targetId).onsuccess = (e) => {
        const target = e.target.result;
        if (!target || (target.type !== "income" && target.type !== "expense")) {
          return fail(new Error("Only income and expenses can be corrected."));
        }
        tx.objectStore("shopping_checkouts").get(targetId).onsuccess = (ck) => {
          if (ck.target.result) return fail(new Error("Reverse this shopping purchase instead of correcting it."));
          tx.objectStore("ledger_transactions").index("by_operationId").getAll(targetId).onsuccess = (ev) => {
            const accountId = ev.target.result[0]?.accountId;
            if (!accountId) return fail(new Error("Transaction not found."));
            type = kind || target.type;
            reverseInTransaction(tx, targetId, fail, () => {
              postInTransaction(tx, replacementId, {
                accountId,
                type,
                amount,
                description: description ?? target.description,
                categoryId: categoryId || target.categoryId,
                occurredOn: occurredOn || target.occurredOn
              }, fail);
            });
          };
        };
      };
    });
  } catch (error) {
    failWrite(error, "This correction was already recorded.");
  }
  emit("finance.transaction.created", { id: targetId, type: "reversal" });
  emit("finance.transaction.created", { id: replacementId, type });
  return replacementId;
}

const addDebtEntry = (tx, operationId, debtId, deltaMinor, currency) =>
  tx.objectStore("debt_entries").add({ id: crypto.randomUUID(), operationId, debtId, deltaMinor, currency });

export async function openDebt(id, { name, direction, amount, currency = BASE_CURRENCY }) {
  const value = parsePositive(amount);
  if (!name?.trim()) throw new Error("Enter a name and an amount above zero.");
  if (direction !== "payable" && direction !== "receivable") throw new Error("Choose whether you owe this debt or it is owed to you.");
  if (!isCurrency(currency)) throw new Error("New debts use EUR only.");
  try {
    await run(ALL, "readwrite", (tx) => {
      tx.objectStore("debts").add({ id, name: name.trim(), direction, currency: BASE_CURRENCY, archived: false, createdAt: now(), updatedAt: now() });
      write(tx, id, "opening_debt", []);
      addDebtEntry(tx, id, id, value, BASE_CURRENCY);
    });
  } catch (error) {
    failWrite(error, "This debt was already recorded.");
  }
  emit("finance.debt.updated", { id });
}

export async function updateDebt(id, { name, updatedAt }) {
  if (!name?.trim()) throw new Error("Enter a debt name.");
  await run(["debts"], "readwrite", (tx, done, fail) => {
    tx.objectStore("debts").get(id).onsuccess = (e) => {
      try {
        if (!e.target.result) return fail(new Error("Debt not found."));
        if (updatedAt !== undefined) assertCurrent(e.target.result, updatedAt, "debt");
        tx.objectStore("debts").put(stamp({ ...e.target.result, name: name.trim() }));
      } catch (error) { fail(error); }
    };
  });
  emit("finance.debt.updated", { id });
}

export async function archiveDebt(id, archived = true, loaded) {
  await run(["debts", "debt_entries"], "readwrite", (tx, done, fail) => {
    tx.objectStore("debts").get(id).onsuccess = (e) => {
      const debt = e.target.result;
      if (!debt) return fail(new Error("Debt not found."));
      try { if (loaded !== undefined) assertCurrent(debt, loaded, "debt"); }
      catch (error) { return fail(error); }
      if (!archived) {
        tx.objectStore("debts").put(stamp({ ...debt, archived }));
        return;
      }
      tx.objectStore("debt_entries").getAll().onsuccess = (rows) => {
        if (remaining(rows.target.result || [], id) > 0n) return fail(new Error("Settle the remaining balance before archiving this debt."));
        tx.objectStore("debts").put(stamp({ ...debt, archived }));
      };
    };
  });
  emit("finance.debt.updated", { id });
}

export async function changeDebt(id, { debtId, accountId, amount, reason }) {
  const text = String(amount || "").trim();
  const value = parseAmount(text.replace(/^-/, ""));
  const delta = accountId ? -value : text.startsWith("-") ? -value : value;
  if (!value || (accountId && text.startsWith("-"))) throw new Error("Enter a valid amount.");
  if (!accountId && !reason?.trim()) throw new Error("An adjustment needs a reason.");
  try {
    await run(ALL, "readwrite", (tx, done, fail) => {
      tx.objectStore("debts").get(debtId).onsuccess = (e) => {
        const debt = e.target.result;
        if (!debt) return fail(new Error("Debt not found."));
        if (debt.archived) return fail(new Error("This debt is archived."));
        if (debt.currency !== BASE_CURRENCY) return fail(new Error("New debt activity is available only in EUR. Historical records are preserved."));
        tx.objectStore("debt_entries").getAll().onsuccess = (d) => {
          if (remaining(d.target.result, debtId) + BigInt(delta) < 0n) return fail(new Error("That is more than the remaining debt."));
          const record = (rows, type) => {
            write(tx, id, type, rows, { description: reason?.trim() || debt.name });
            addDebtEntry(tx, id, debtId, delta, debt.currency);
          };
          if (!accountId) return record([], "debt_adjustment");
          tx.objectStore("accounts").get(accountId).onsuccess = (a) => {
            try {
              const account = requireEur(a.target.result, "Debt payments");
              if (account.currency !== debt.currency) return fail(new Error("Choose an EUR account."));
              const owe = debt.direction === "payable";
              record([{ accountId, amountMinor: owe ? -value : value, currency: debt.currency }], owe ? "debt_payment" : "debt_receipt");
            } catch (error) {
              fail(error);
            }
          };
        };
      };
    });
  } catch (error) {
    failWrite(error, "This debt entry was already recorded.");
  }
  emit("finance.debt.updated", { id: debtId });
  emit("finance.transaction.created", { id, type: accountId ? "debt_payment" : "debt_adjustment" });
}

export const balance = (rows, accountId) =>
  rows.reduce((sum, r) => (r.accountId === accountId ? sum + BigInt(r.amountMinor) : sum), 0n);

export async function addCategory(id, { name, kind }) {
  if (!name?.trim()) throw new Error("Enter a category name.");
  if (kind !== "income" && kind !== "expense") throw new Error("Choose income or expense.");
  try {
    await run(["categories"], "readwrite", (tx) => { tx.objectStore("categories").add({ id, name: name.trim(), kind }); });
  } catch (error) {
    failWrite(error, "This category already exists.");
  }
  emit("finance.category.updated", { id });
}

export async function move(id, type, payload) {
  if (type && typeof type === "object") { payload = type; type = null; }
  const from = payload.from ?? payload.fromId;
  const to = payload.to ?? payload.toId;
  const sent = parsePositive(payload.amount);
  if (!from || !to) throw new Error("Choose both accounts.");
  if (from === to) throw new Error("Choose two different accounts.");
  try {
    await run(ALL, "readwrite", (tx, done, fail) => {
      tx.objectStore("accounts").getAll().onsuccess = (e) => {
        try {
          const a = requireEur(e.target.result.find((x) => x.id === from), "Transfers");
          const b = requireEur(e.target.result.find((x) => x.id === to), "Transfers");
          if (a.currency !== b.currency) return fail(new Error("Transfers stay in EUR. Historical currency conversion is no longer available."));
          write(tx, id, "transfer", [
            { accountId: from, amountMinor: -sent, currency: a.currency },
            { accountId: to, amountMinor: sent, currency: b.currency }
          ], payload.description ? { description: String(payload.description).trim() } : {});
        } catch (error) {
          fail(error);
        }
      };
    });
  } catch (error) {
    failWrite(error, "This transfer was already recorded.");
  }
  emit("finance.transaction.created", { id, type: "transfer" });
}

export async function adjust(id, { accountId, amount, reason }) {
  const text = String(amount || "").trim();
  const value = parseAmount(text.replace(/^-/, "")) * (text.startsWith("-") ? -1 : 1);
  if (!value || !reason?.trim()) throw new Error("Enter a non-zero amount and a reason.");
  try {
    await run(ALL, "readwrite", (tx, done, fail) => {
      tx.objectStore("accounts").get(accountId).onsuccess = (e) => {
        try {
          const account = requireEur(e.target.result, "Balance adjustments");
          write(tx, id, "cash_adjustment", [{ accountId, amountMinor: value, currency: account.currency }], { description: reason.trim() });
        } catch (error) {
          fail(error);
        }
      };
    });
  } catch (error) {
    failWrite(error, "This adjustment was already recorded.");
  }
  emit("finance.transaction.created", { id, type: "cash_adjustment" });
}

export const goalTotal = (rows, goalId) => rows.reduce((s, r) => (r.goalId === goalId ? s + BigInt(r.amountMinor) : s), 0n);
const addAllocation = (tx, operationId, goalId, amountMinor, currency) =>
  tx.objectStore("savings_allocations").add({ id: crypto.randomUUID(), operationId, goalId, amountMinor, currency });

export async function addGoal(id, { name, amount, kind = "goal", currency = BASE_CURRENCY }) {
  const targetMinor = kind === "general" ? 0 : parsePositive(amount);
  if (!name?.trim()) throw new Error("Enter a name and a target above zero.");
  if (!isCurrency(currency)) throw new Error("New savings goals use EUR only.");
  try {
    await run(["savings_goals"], "readwrite", (tx) => {
      tx.objectStore("savings_goals").add({ id, name: name.trim(), kind, currency: BASE_CURRENCY, targetMinor, archived: false, createdAt: now(), updatedAt: now() });
    });
  } catch (error) {
    failWrite(error, "This savings goal already exists.");
  }
  emit("goal.updated", { id });
}

export async function updateGoal(id, { name, amount, kind, updatedAt }) {
  if (!name?.trim()) throw new Error("Enter a goal name.");
  await run(["savings_goals"], "readwrite", (tx, done, fail) => {
    tx.objectStore("savings_goals").get(id).onsuccess = (e) => {
      try {
        const goal = e.target.result;
        if (!goal) return fail(new Error("Goal not found."));
        if (updatedAt !== undefined) assertCurrent(goal, updatedAt, "savings goal");
        const nextKind = kind || goal.kind;
        const targetMinor = nextKind === "general" ? 0 : (amount ? parsePositive(amount) : goal.targetMinor);
        tx.objectStore("savings_goals").put(stamp({ ...goal, name: name.trim(), kind: nextKind, targetMinor }));
      } catch (error) { fail(error); }
    };
  });
  emit("goal.updated", { id });
}

export async function archiveGoal(id, archived = true, loaded) {
  await run(["savings_goals"], "readwrite", (tx, done, fail) => {
    tx.objectStore("savings_goals").get(id).onsuccess = (e) => {
      try {
        if (!e.target.result) return fail(new Error("Goal not found."));
        if (loaded !== undefined) assertCurrent(e.target.result, loaded, "savings goal");
        tx.objectStore("savings_goals").put(stamp({ ...e.target.result, archived }));
      } catch (error) { fail(error); }
    };
  });
  emit("goal.updated", { id });
}

export async function allocate(id, { goalId, direction, amount }) {
  const value = parsePositive(amount) * (direction === "withdraw" ? -1 : 1);
  try {
    await run(ALL, "readwrite", (tx, done, fail) => {
      const data = {};
      const names = ["accounts", "ledger_transactions", "savings_allocations", "savings_goals"];
      let left = names.length;
      for (const n of names) tx.objectStore(n).getAll().onsuccess = (e) => {
        data[n] = e.target.result;
        if (--left) return;
        const goal = data.savings_goals.find((g) => g.id === goalId);
        if (!goal) return fail(new Error("Goal not found."));
        if (goal.archived) return fail(new Error("This goal is archived."));
        if (goal.currency !== BASE_CURRENCY) return fail(new Error("New savings allocations use EUR only."));
        if (goalTotal(data.savings_allocations, goalId) + BigInt(value) < 0n) return fail(new Error("The goal does not hold that much."));
        if (value > 0 && BigInt(value) > available(data, goal.currency)) return fail(new Error("Not enough unallocated EUR."));
        write(tx, id, "savings_earmark", [], { description: goal.name });
        addAllocation(tx, id, goalId, value, goal.currency);
      };
    });
  } catch (error) {
    failWrite(error, "This allocation was already recorded.");
  }
  emit("goal.updated", { id: goalId });
  emit("finance.transaction.created", { id, type: "savings_earmark" });
}

export const available = (data, currency = BASE_CURRENCY) =>
  data.accounts.filter((a) => a.currency === currency && !a.archived).reduce((s, a) => s + balance(data.ledger_transactions, a.id), 0n) -
  data.savings_allocations.reduce((s, r) => (r.currency === currency ? s + BigInt(r.amountMinor) : s), 0n);

export async function addBudget(id, { period, categoryId, amount, currency = BASE_CURRENCY }) {
  const amountMinor = parsePositive(amount);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || !categoryId) throw new Error("Choose a month, a category and an amount.");
  if (!isCurrency(currency)) throw new Error("New budgets use EUR only.");
  try {
    await run(["budgets"], "readwrite", (tx, done, fail) => {
      const store = tx.objectStore("budgets");
      store.getAll().onsuccess = (e) => {
        if (e.target.result.some((b) => !b.archived && b.period === period && b.categoryId === categoryId && b.currency === BASE_CURRENCY)) {
          return fail(new Error("That budget already exists."));
        }
        store.add({ id, period, categoryId, currency: BASE_CURRENCY, amountMinor, archived: false, createdAt: now(), updatedAt: now() });
      };
    });
  } catch (error) {
    failWrite(error, "This budget already exists.");
  }
  emit("finance.budget.updated", { id });
}

export async function updateBudget(id, { amount, updatedAt }) {
  const amountMinor = parsePositive(amount);
  await run(["budgets"], "readwrite", (tx, done, fail) => {
    tx.objectStore("budgets").get(id).onsuccess = (e) => {
      try {
        if (!e.target.result) return fail(new Error("Budget not found."));
        if (updatedAt !== undefined) assertCurrent(e.target.result, updatedAt, "budget");
        tx.objectStore("budgets").put(stamp({ ...e.target.result, amountMinor }));
      } catch (error) { fail(error); }
    };
  });
  emit("finance.budget.updated", { id });
}

export async function archiveBudget(id, archived = true, loaded) {
  await run(["budgets"], "readwrite", (tx, done, fail) => {
    tx.objectStore("budgets").get(id).onsuccess = (e) => {
      try {
        if (!e.target.result) return fail(new Error("Budget not found."));
        if (loaded !== undefined) assertCurrent(e.target.result, loaded, "budget");
        tx.objectStore("budgets").put(stamp({ ...e.target.result, archived }));
      } catch (error) { fail(error); }
    };
  });
  emit("finance.budget.updated", { id });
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

export function between({ operations, ledger_transactions: rows, savings_allocations: allocations = [] }, from, to, currency = BASE_CURRENCY) {
  const byId = new Map(operations.map((o) => [o.id, o]));
  const out = {
    income: 0n, expense: 0n, flow: 0n,
    debtPaid: 0n, debtReceived: 0n, adjustments: 0n, savingsAllocated: 0n,
    byCategory: new Map()
  };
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
    if (source.type === "debt_payment") out.debtPaid += -v;
    if (source.type === "debt_receipt") out.debtReceived += v;
    if (source.type === "cash_adjustment") out.adjustments += v;
  }
  for (const row of allocations) {
    const op = byId.get(row.operationId);
    if (!op || row.currency !== currency || op.occurredOn < from || op.occurredOn > to) continue;
    const source = op.type === "reversal" ? byId.get(op.reversesOperationId) : op;
    if (source?.type === "savings_earmark") out.savingsAllocated += BigInt(row.amountMinor);
  }
  return out;
}

/**
 * Default a checkout to a finance category only when every bought item shares one
 * shopping category and exactly one expense category has that same name.
 * Mixed shopping categories stay uncategorized until the user chooses.
 */
export function suggestedCheckoutCategory(items, categories) {
  const names = new Set((items || []).map((item) => foldText(item.category || "").trim()).filter(Boolean));
  if (names.size !== 1) return "";
  const wanted = [...names][0];
  const matches = (categories || []).filter((category) => category.kind === "expense" && foldText(category.name) === wanted);
  return matches.length === 1 ? matches[0].id : "";
}

export async function checkout(id, { accountId, categoryId, ...prices }) {
  const chosen = String(categoryId || "").trim();
  const lines = Object.entries(prices).filter(([key]) => key !== "accountId" && key !== "categoryId").map(([itemId, text]) => ({ itemId, totalMinor: parseAmount(text) }));
  const total = lines.reduce((s, l) => s + BigInt(l.totalMinor), 0n);
  if (!total || total > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("Enter the price of each item.");
  try {
    await run([...ALL, "shopping_items", "shopping_checkouts", "shopping_checkout_lines"], "readwrite", (tx, done, fail) => {
      tx.objectStore("accounts").get(accountId).onsuccess = (e) => {
        try {
          const account = requireEur(e.target.result, "Shopping checkout");
          const record = () => {
            write(tx, id, "expense", [{ accountId, amountMinor: -Number(total), currency: account.currency }], {
              description: "Shopping",
              ...(chosen && { categoryId: chosen })
            });
            tx.objectStore("shopping_checkouts").add({ id, accountId, currency: account.currency, totalMinor: Number(total), reversed: false, createdAt: now() });
            for (const line of lines) tx.objectStore("shopping_items").get(line.itemId).onsuccess = (ev) => {
              const item = ev.target.result;
              if (!item || item.linkedTransactionId) return fail(new Error("An item was already recorded."));
              tx.objectStore("shopping_checkout_lines").add({ id: crypto.randomUUID(), checkoutId: id, name: item.name, quantity: item.quantity, totalMinor: line.totalMinor });
              tx.objectStore("shopping_items").put({ ...item, linkedTransactionId: id });
            };
          };
          if (!chosen) return record();
          tx.objectStore("categories").get(chosen).onsuccess = (ev) => {
            if (ev.target.result?.kind !== "expense") return fail(new Error("Choose an expense category, or leave the purchase uncategorized."));
            record();
          };
        } catch (error) {
          fail(error);
        }
      };
    });
  } catch (error) {
    failWrite(error, "This purchase was already recorded.");
  }
  emit("shopping.checkout.created", { id });
  emit("finance.transaction.created", { id, type: "expense" });
}

export async function distribute(id, { accountId, income, parts }) {
  const received = income ? parseAmount(income) : 0;
  const planned = parts.reduce((s, p) => s + BigInt(p.value), 0n);
  if (!planned) throw new Error("Assign an amount to at least one destination.");
  if (received && planned > BigInt(received)) throw new Error("You assigned more than the income.");
  try {
    await run(ALL, "readwrite", (tx, done, fail) => {
      const names = ["accounts", "ledger_transactions", "savings_allocations", "savings_goals", "debts", "debt_entries"], data = {};
      let left = names.length;
      for (const n of names) tx.objectStore(n).getAll().onsuccess = (e) => {
        data[n] = e.target.result;
        if (--left) return;
        try {
          const account = requireEur(data.accounts.find((a) => a.id === accountId), "Income allocation");
          const { currency } = account;
          if (BigInt(received) + available(data, currency) < planned) return fail(new Error("Not enough unallocated EUR."));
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
        } catch (error) {
          fail(error);
        }
      };
    });
  } catch (error) {
    failWrite(error, "This allocation plan was already recorded.");
  }
  emit("finance.transaction.created", { id, type: "distribute" });
}

export function scanCurrencies(data) {
  const historical = [];
  for (const [store, rows] of Object.entries(data || {})) {
    for (const row of rows || []) {
      if (row?.currency && row.currency !== BASE_CURRENCY && isKnownCurrency(row.currency)) {
        historical.push({ store, id: row.id, currency: row.currency });
      }
    }
  }
  return historical;
}
