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

// Day arithmetic on plain calendar numbers (days since 1970-01-01 in the proleptic Gregorian
// calendar). It never touches a time zone, so it gives the same result as the local-noon
// Date path in every zone, and it is many times faster on long habit histories.
function dayNumber(value) {
  const s = String(value);
  if (s.length !== 10 || s[4] !== "-" || s[7] !== "-") return null;
  const y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d) || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function fromDayNumber(n) {
  const z = n + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
  return `${String(y).padStart(4, "0")}-${pad2(m)}-${pad2(d)}`;
}

export function isValidIso(value) {
  if (!ISO.test(String(value || ""))) return false;
  const n = dayNumber(value);
  return n != null && fromDayNumber(n) === value;
}

export function requireIso(value, label = "date") {
  if (!isValidIso(value)) throw new Error(`Choose a valid ${label}.`);
  return value;
}

export function addDays(value, days) {
  const n = dayNumber(value);
  if (n != null && Number.isInteger(days)) return fromDayNumber(n + days);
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
  const na = dayNumber(a), nb = dayNumber(b);
  if (na != null && nb != null) return nb - na;
  return Math.round((fromIso(b) - fromIso(a)) / 86400000);
}

/** Monday = 0 … Sunday = 6. */
export const weekday = (value) => {
  const n = dayNumber(value);
  // 1970-01-01 was a Thursday (Monday-based index 3).
  if (n != null) return (((n + 3) % 7) + 7) % 7;
  return (fromIso(value).getDay() + 6) % 7;
};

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
