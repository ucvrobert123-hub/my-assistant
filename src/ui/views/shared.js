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
  Dashboard: "A calm command center for money, health, goals, and the day ahead.",
  Finance: "Private balances, cash flow, debts, and savings in one place.",
  Health: "Weight, nutrition, and training recorded on this device.",
  "Goal Center": "Personal goals, savings targets, and remaining obligations.",
  "Weekly Review": "Ten slides built from this week’s stored records.",
  "Activity Calendar": "Days with records, shown without treating missing data as inactivity.",
  "Timeline & Journal": "A chronological record of activity and private notes.",
  "Settings & Backup": "Local backup, restore, assistant provider, and notification controls.",
  Reminders: "One-time and recurring reminders stored on this device.",
  Planning: "Tasks, priorities, and routines for the days ahead.",
  Shopping: "Lists, templates, and optional Finance recording after you confirm."
};
export const view = (title, ...children) =>
  h("section", { className: "view" }, h("header", { className: "view-header" },
    h("h1", { className: "view-title", textContent: title }),
    LEADS[title] ? h("p", { className: "view-lead", textContent: LEADS[title] }) : null
  ), ...children);
