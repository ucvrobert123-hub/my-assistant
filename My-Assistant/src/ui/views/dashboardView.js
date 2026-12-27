export const dashboardView = {
  id: "dashboard",
  label: "Dashboard",
  title: "Dashboard — My Assistant",
  render() {
    const section = document.createElement("section");
    section.className = "view view--dashboard";
    section.innerHTML = `
      <header class="view-header">
        <p class="view-eyebrow">Overview</p>
        <h1 class="view-title">Dashboard</h1>
        <p class="view-subtitle">Personal workspace overview.</p>
      </header>
      <div class="surface-card">
        <p class="view-subtitle">Ready for local IndexedDB operations (my-assistant-db v1).</p>
      </div>
    `;
    return section;
  }
};
