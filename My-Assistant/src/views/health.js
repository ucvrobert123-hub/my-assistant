import { addHealthLog, getHealthLogs } from "../services/healthService.js";

export async function renderHealth(container) {
  const logs = await getHealthLogs();
  const rows = logs
    .slice()
    .reverse()
    .map((l) => `<li>${l.metric ? `[${l.metric}] ` : ""}${l.note}</li>`)
    .join("");

  container.innerHTML = `
    <div class="card">
      <form id="healthForm" class="row">
        <input name="metric" placeholder="Metrică (ex: somn, pași)">
        <input name="note" placeholder="Notiță" required>
        <button type="submit">Salvează</button>
      </form>
      <ul style="margin-top:14px;padding-left:18px;">${rows || "<li>Nicio intrare încă.</li>"}</ul>
    </div>
  `;

  container.querySelector("#healthForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await addHealthLog({ metric: fd.get("metric"), note: fd.get("note") });
    renderHealth(container);
  });
}
