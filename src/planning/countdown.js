export function daysUntil(date, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "") || !/^\d{4}-\d{2}-\d{2}$/.test(today || "")) return null;
  const from = new Date(`${today}T12:00:00`);
  const to = new Date(`${date}T12:00:00`);
  return Math.round((to - from) / 86400000);
}

export const DUE_SLOTS = [8, 12, 16, 20];

export function countdownNotices({ id, title, dueDate, today, hour = 0, href, kind = "task" }) {
  const days = daysUntil(dueDate, today);
  if (days == null || days > 3) return [];
  if (days >= 1) {
    const when = days === 1 ? "Tomorrow" : `In ${days} days`;
    return [{
      id: `notif:${kind}:${id}:${dueDate}:in${days}`,
      title: `${when}: ${title}`,
      body: dueDate,
      href
    }];
  }
  return DUE_SLOTS.filter((slot) => hour >= slot).map((slot) => ({
    id: `notif:${kind}:${id}:${today}:slot${slot}`,
    title: days < 0 ? `Still open: ${title}` : `Due today: ${title}`,
    body: days < 0 ? `Was due ${dueDate}` : dueDate,
    href
  }));
}
