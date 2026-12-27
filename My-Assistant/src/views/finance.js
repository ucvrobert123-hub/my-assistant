import { addTransaction, getFinanceSummary } from "../services/financeService.js";

export async function renderFinance(container) {
  const { items, balance } = await getFinanceSummary();
  const rows = items
    .slice()
    .reverse()
    .map((i) => `<li>${i.title}: <strong>${Number(i.amount).toFixed(2)} RON</strong></li>`)
    .join("");

  container.innerHTML = `
    <div class="card">
      <strong>Sold: ${balance.toFixed(2)} RON</strong>
      <form id="finForm" class="row">
        <input name="title" placeholder="Descriere" required>
        <input name="amount" type="number" step="0.01" placeholder="Sumă" required>
        <select name="type">
          <option value="expense">Cheltuială</option>
          <option value="income">Venit</option>
        </select>
        <button type="submit">Adaugă</button>
      </form>
      <ul style="margin-top:14px;padding-left:18px;">${rows || "<li>Nicio tranzacție încă.</li>"}</ul>
    </div>
  `;

  container.querySelector("#finForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await addTransaction({
      title: fd.get("title"),
      amount: fd.get("amount"),
      type: fd.get("type"),
    });
    renderFinance(container);
  });
}
