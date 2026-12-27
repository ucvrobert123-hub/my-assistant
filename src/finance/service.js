import { run } from "../core/db/client.js";
import { parseAmount } from "./money.js";

const READ = ["accounts", "operations", "ledger_transactions"];
const ALL = [...READ, "audit_log"];
const now = () => new Date().toISOString();

export const load = () => run(READ, "readonly", (tx, done) => {
  const data = {};
  for (const n of READ) tx.objectStore(n).getAll().onsuccess = (e) => { data[n] = e.target.result; done(data); };
});

function write(tx, id, type, rows, extra = {}) {
  const createdAt = now();
  tx.objectStore("operations").add({ id, type, createdAt, occurredOn: new Date().toLocaleDateString("en-CA"), ...extra });
  for (const r of rows) tx.objectStore("ledger_transactions").add({ id: crypto.randomUUID(), operationId: id, type, ...r });
  tx.objectStore("audit_log").add({ id: crypto.randomUUID(), operationId: id, action: type, createdAt });
}
// The id comes from the form, so a repeated submit cannot post twice.
const once = (p) => p.catch((e) => { if (e?.name !== "ConstraintError") throw e; });

export async function openAccount(id, { name, currency, amount }) {
  if (!name.trim()) throw new Error("Enter an account name.");
  const amountMinor = parseAmount(amount);
  return once(run(ALL, "readwrite", (tx) => {
    tx.objectStore("accounts").add({ id, name: name.trim(), currency, createdAt: now() });
    write(tx, id, "opening_cash", [{ accountId: id, amountMinor, currency }]);
  }));
}

export async function post(id, { accountId, type, amount, description }) {
  const value = parseAmount(amount);
  if (value === 0) throw new Error("Amount must be above zero.");
  return once(run(ALL, "readwrite", (tx, done, fail) => {
    tx.objectStore("accounts").get(accountId).onsuccess = (e) => {
      const account = e.target.result;
      if (!account) return fail(new Error("Account not found."));
      write(tx, id, type, [{ accountId, amountMinor: type === "income" ? value : -value, currency: account.currency }],
        { description: description.trim() });
    };
  }));
}

export function reverse(targetId) {
  return run(ALL, "readwrite", (tx, done, fail) => {
    tx.objectStore("operations").get(targetId).onsuccess = (e) => {
      const target = e.target.result;
      if (!["income", "expense"].includes(target?.type)) return fail(new Error("This entry cannot be reversed."));
      tx.objectStore("ledger_transactions").index("by_operationId").getAll(targetId).onsuccess = (ev) => {
        write(tx, crypto.randomUUID(), "reversal",
          ev.target.result.map((r) => ({ accountId: r.accountId, amountMinor: -r.amountMinor, currency: r.currency })),
          { reversesOperationId: targetId, occurredOn: target.occurredOn });
      };
    };
  });
}

export const balance = (rows, accountId) =>
  rows.reduce((sum, r) => (r.accountId === accountId ? sum + BigInt(r.amountMinor) : sum), 0n);
