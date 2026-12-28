// Calendar dates are kept as local "YYYY-MM-DD" strings. Arithmetic goes through local
// noon so daylight-saving changes and UTC offsets can never move a record to another day.

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export const pad2 = (n) => String(n).padStart(2, "0");

export function toIso(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export const localToday = (now = new Date()) => toIso(now);

export function fromIso(value) {
  const [y, m, d] = String(value).split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export function isValidIso(value) {
  if (!ISO.test(String(value || ""))) return false;
  return toIso(fromIso(value)) === value;
}

export function requireIso(value, label = "date") {
  if (!isValidIso(value)) throw new Error(`Choose a valid ${label}.`);
  return value;
}

export function addDays(value, days) {
  const d = fromIso(value);
  return toIso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 12));
}

export function addMonths(value, months) {
  const d = fromIso(value);
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1, 12);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0, 12).getDate();
  return toIso(new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), last), 12));
}

/** Whole calendar days from `a` to `b` (positive when b is later). */
export function daysBetween(a, b) {
  return Math.round((fromIso(b) - fromIso(a)) / 86400000);
}

/** Monday = 0 … Sunday = 6. */
export const weekday = (value) => (fromIso(value).getDay() + 6) % 7;

export const weekStart = (value) => addDays(value, -weekday(value));

export const monthStart = (value) => `${value.slice(0, 7)}-01`;

export function monthEnd(value) {
  const d = fromIso(value);
  return toIso(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12));
}

export const daysInMonth = (value) => Number(monthEnd(value).slice(8));

export const isLeapYear = (year) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

export function* eachDay(from, to) {
  for (let d = from; d <= to; d = addDays(d, 1)) yield d;
}

export const maxIso = (...values) => values.filter(Boolean).reduce((a, b) => (a > b ? a : b));
export const minIso = (...values) => values.filter(Boolean).reduce((a, b) => (a < b ? a : b));

export const inRange = (value, from, to) => Boolean(value) && value >= from && value <= to;

/** Calendar date of an ISO timestamp in the device's time zone. */
export function isoDateOf(timestamp) {
  const d = new Date(timestamp);
  return Number.isNaN(d.getTime()) ? "" : toIso(d);
}

const FORMATTER = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const MONTH_FORMATTER = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });

export const formatDay = (value) => (isValidIso(value) ? FORMATTER.format(fromIso(value)) : "");
export const formatMonth = (value) => MONTH_FORMATTER.format(fromIso(`${String(value).slice(0, 7)}-01`));

export function formatRange(from, to) {
  if (from === to) return formatDay(from);
  return `${formatDay(from)} – ${formatDay(to)}`;
}

/** Human duration between two dates, e.g. "3 months, 4 days". */
export function formatDuration(from, to) {
  const total = daysBetween(from, to);
  if (total < 0) return "";
  if (total === 0) return "Same day";
  let months = 0;
  while (addMonths(from, months + 1) <= to) months += 1;
  const days = daysBetween(addMonths(from, months), to);
  const years = Math.floor(months / 12);
  const restMonths = months % 12;
  const parts = [];
  if (years) parts.push(`${years} ${years === 1 ? "year" : "years"}`);
  if (restMonths) parts.push(`${restMonths} ${restMonths === 1 ? "month" : "months"}`);
  if (days || !parts.length) parts.push(`${days} ${days === 1 ? "day" : "days"}`);
  return parts.join(", ");
}

/** Preset review windows ending today. Each returns an inclusive [from, to]. */
export function presetRange(preset, today) {
  if (preset === "7d") return [addDays(today, -6), today];
  if (preset === "30d") return [addDays(today, -29), today];
  if (preset === "90d") return [addDays(today, -89), today];
  if (preset === "12m") return [addDays(addMonths(today, -12), 1), today];
  throw new Error(`Unknown range ${preset}.`);
}
