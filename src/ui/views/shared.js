export function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  if (props.name) el.setAttribute("name", props.name);
  if (props.ariaLabel) el.setAttribute("aria-label", props.ariaLabel);
  for (const key of Object.keys(props)) {
    if ((key.startsWith("aria-") || key.startsWith("data-")) && props[key] != null) el.setAttribute(key, props[key]);
  }
  el.append(...children.flat(Infinity).filter((child) => child != null && child !== false));
  return el;
}
const LEADS = {
  Dashboard: "Goals, food, spending, and what is due today.",
  Finance: "Accounts, spending, debts, and savings in one place.",
  Health: "Weight, nutrition, and training recorded on this device.",
  "Goal Center": "Personal goals, savings targets, and remaining obligations.",
  "Weekly Review": "Ten slides built from this week’s stored records.",
  "Activity Calendar": "Days with records, shown without treating missing data as inactivity.",
  "Life Timeline": "A chronological record of activity across every module.",
  "Progress Journal": "Achievements, reflections, and important moments, recorded as they happen.",
  Consistency: "Habits measured against the rhythm you chose. Missed days are not failures.",
  Milestones: "The big goals and what you have already reached.",
  "Reality Check": "What your stored records actually show, with their period and source.",
  "Settings & Backup": "Local backup, restore, and notification controls.",
  Reminders: "One-time and recurring reminders stored on this device.",
  Planning: "Tasks, priorities, and routines for the days ahead.",
  Shopping: "Lists, templates, and optional Finance recording after you confirm."
};
export const view = (title, ...children) =>
  h("section", { className: "view" }, h("header", { className: "view-header" },
    h("h1", { className: "view-title", textContent: title }),
    LEADS[title] ? h("p", { className: "view-lead", textContent: LEADS[title] }) : null
  ), ...children);
