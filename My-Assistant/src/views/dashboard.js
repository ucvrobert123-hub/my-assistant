import { getFinanceSummary } from "../services/financeService.js";
import { getHealthLogs } from "../services/healthService.js";

export async function renderDashboard(container) {
  const [{ items, balance }, logs] = await Promise.all([
    getFinanceSummary(),
    getHealthLogs(),
  ]);
  container.innerHTML = `
    <div class="card">
      <strong>Sold curent:</strong> ${balance.toFixed(2)} RON · <strong>Tranzacții:</strong> ${items.length}
    </div>
    <div class="card">
      <strong>Jurnal Health:</strong> ${logs.length} intrări salvate local (IndexedDB).
    </div>
  `;
}
