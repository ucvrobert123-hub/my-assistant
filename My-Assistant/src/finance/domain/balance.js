import { formatMinorToMajorString, fromBigIntMinor, toBigIntMinor } from "./money.js";

export function calculateAccountBalance(account, entries = []) {
  let balanceBig = 0n;
  for (const entry of entries) balanceBig += toBigIntMinor(entry.amountMinor, "entry.amountMinor");
  const balanceMinor = fromBigIntMinor(balanceBig, "balanceMinor");
  return { accountId: account.id, currency: account.currency, balanceMinor, balanceFormatted: formatMinorToMajorString(balanceMinor, account.currency), entryCount: entries.length };
}

export function calculateBalancesByAccount(accounts = [], entries = []) {
  const byAccount = new Map();
  for (const entry of entries) {
    if (!byAccount.has(entry.accountId)) byAccount.set(entry.accountId, []);
    byAccount.get(entry.accountId).push(entry);
  }
  return accounts.map((account) => ({ account, balance: calculateAccountBalance(account, byAccount.get(account.id) || []) }));
}

export function buildLedgerTimeline(account, entries = []) {
  const sorted = [...entries].sort((a, b) => {
    const da = a.occurredOn || a.occurredAt || "";
    const db = b.occurredOn || b.occurredAt || "";
    if (da !== db) return da < db ? -1 : 1;
    return (a.createdAt || "").localeCompare(b.createdAt || "");
  });
  let runningBig = 0n;
  const timeline = sorted.map((entry) => {
    const before = fromBigIntMinor(runningBig, "runningBalanceBeforeMinor");
    runningBig += toBigIntMinor(entry.amountMinor, "entry.amountMinor");
    const after = fromBigIntMinor(runningBig, "runningBalanceAfterMinor");
    return { ...entry, runningBalanceBeforeMinor: before, runningBalanceAfterMinor: after };
  });
  return { account, balance: calculateAccountBalance(account, sorted), entries: timeline };
}
