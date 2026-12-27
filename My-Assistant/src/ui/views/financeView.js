export const financeView = {
  id: "finance",
  label: "Finance",
  title: "Finance — My Assistant",
  render() {
    const section = document.createElement("section");
    section.className = "view view--finance";
    section.innerHTML = `
      <header class="view-header">
        <p class="view-eyebrow">Finance Core</p>
        <h1 class="view-title">Finance</h1>
        <p class="view-subtitle">Accounts, ledger, debts, savings, and budgets.</p>
      </header>
      <div class="surface-card">
        <p class="view-subtitle">Ready for local IndexedDB operations (my-assistant-db v1).</p>
      </div>
    `;
    return section;
  }
};
