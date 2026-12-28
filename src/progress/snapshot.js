import { readStores } from "./store.js";
import { fromLegacy, isLegacyJournal, sortEntries } from "./journal.js";

const NAMES = [
  "journal_entries", "habits", "habit_completions", "milestones", "meta", "workout_sessions",
  "accounts", "operations", "ledger_transactions", "savings_goals", "savings_allocations"
];

/** One consistent read of everything the Personal OS views derive their figures from. */
export async function loadSnapshot() {
  const data = await readStores(NAMES);
  data.journal = sortEntries([...data.journal_entries, ...data.meta.filter(isLegacyJournal).map(fromLegacy)]);
  data.weights = data.meta.filter((m) => m.id.startsWith("weight:"));
  return data;
}
