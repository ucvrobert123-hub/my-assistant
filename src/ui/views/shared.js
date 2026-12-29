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
  Today: "What needs you today, across every part of your life.",
  Money: "Accounts, spending, debts, and savings in euro. Older lei records stay as they were.",
  Health: "Weight, nutrition, and training recorded on this device.",
  Goals: "Personal goals, savings targets, and the tasks that move them.",
  "Weekly Review": "Slides built from this week’s stored records.",
  Calendar: "Personal events, plus days that already have records. Missing data is not treated as inactivity.",
  "Life Analytics": "Counts from records already stored. No personal score.",
  "Life Timeline": "A chronological record of activity across every module.",
  Journal: "Achievements, reflections, and important moments, recorded as they happen.",
  Habits: "Habits measured against the rhythm you chose. Missed days are not failures.",
  Milestones: "The big goals and what you have already reached.",
  "Reality Check": "What your stored records actually show, with their period and source.",
  "Settings & Backup": "Local backup, restore, preferences, and notification controls.",
  Reminders: "One-time and recurring reminders stored on this device.",
  Plan: "Tasks and reminders by day, with priorities and repeats.",
  Shopping: "Lists, templates, and optional Money recording after you confirm.",
  More: "Every part of My Assistant, with what is waiting in each."
};
export const view = (title, ...children) =>
  h("section", { className: "view" }, h("header", { className: "view-header" },
    h("h1", { className: "view-title", textContent: title }),
    LEADS[title] ? h("p", { className: "view-lead", textContent: LEADS[title] }) : null
  ), ...children);
