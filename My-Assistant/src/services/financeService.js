import { financeRepo } from "../state/store.js";

export async function addTransaction({ title, amount, type }) {
  const cleanTitle = String(title || "").trim();
  const numAmount = Number(amount);
  if (!cleanTitle || Number.isNaN(numAmount)) return null;
  return financeRepo.add({
    title: cleanTitle,
    amount: type === "expense" ? -Math.abs(numAmount) : Math.abs(numAmount),
    type: type === "expense" ? "expense" : "income",
  });
}

export async function getFinanceSummary() {
  const items = await financeRepo.list();
  const balance = items.reduce((acc, item) => acc + Number(item.amount || 0), 0);
  return { items, balance };
}
