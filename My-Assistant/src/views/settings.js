import { settingsRepo } from "../state/store.js";

export async function renderSettings(container) {
  const owner = await settingsRepo.get("ownerName", "");
  container.innerHTML = `
    <div class="card">
      <form id="setForm" class="row">
        <input name="ownerName" value="${owner}" placeholder="Nume profil">
        <button type="submit">Salvează</button>
      </form>
      <div id="setStatus" style="margin-top:10px;color:var(--muted);"></div>
    </div>
  `;

  container.querySelector("#setForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await settingsRepo.set("ownerName", String(fd.get("ownerName") || "").trim());
    const st = container.querySelector("#setStatus");
    if (st) st.textContent = "Salvat în IndexedDB.";
  });
}
