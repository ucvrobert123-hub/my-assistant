export const healthView = {
  id: "health",
  label: "Health",
  title: "Health — My Assistant",
  render() {
    const section = document.createElement("section");
    section.className = "view view--health";
    section.innerHTML = `
      <header class="view-header">
        <p class="view-eyebrow">Health</p>
        <h1 class="view-title">Health</h1>
        <p class="view-subtitle">Nutrition, workouts, and shopping lists.</p>
      </header>
      <div class="surface-card">
        <p class="view-subtitle">Ready for local IndexedDB operations (my-assistant-db v1).</p>
      </div>
    `;
    return section;
  }
};
