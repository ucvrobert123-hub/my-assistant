import { parseAmount } from "../finance/money.js";
import { addDays, weekday, isValidIso } from "../progress/dates.js";

/*
 * Quick capture turns one typed line into a proposed record, using fixed rules only.
 * Nothing is saved until Robert confirms, and the preview names every rule that fired.
 */

export const CAPTURE_KINDS = [["task", "Task"], ["reminder", "Reminder"], ["expense", "Expense"], ["income", "Income"], ["journal", "Journal note"]];

const PREFIXES = [
  [/^(task|todo)\s*:\s*/i, "task"],
  [/^(remind|reminder)\s*:\s*/i, "reminder"],
  [/^(expense|spent|paid)\s*:\s*/i, "expense"],
  [/^(income|earned|received)\s*:\s*/i, "income"],
  [/^(journal|note)\s*:\s*/i, "journal"]
];
const DAY_NAMES = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const AMOUNT = String.raw`(?:€\s*)?(?:\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?:\s*(?:€|eur|euro|euros))?`;
const LEADING_AMOUNT = new RegExp(`^([+-]?)\\s*(${AMOUNT})\\s+(.+)$`, "i");
const TRAILING_AMOUNT = new RegExp(`^(.+?)\\s+([+-]?)\\s*(${AMOUNT})$`, "i");
const ONLY_AMOUNT = new RegExp(`^([+-]?)\\s*(${AMOUNT})$`, "i");

function toAmount(text) {
  const cleaned = String(text).replace(/\s*(€|eur|euro|euros)\s*$/i, "").replace(/^€\s*/, "").trim();
  try {
    const minor = parseAmount(cleaned);
    return minor > 0 ? { minor, text: cleaned } : null;
  } catch {
    return null;
  }
}

function nextWeekday(today, target) {
  const diff = (target - weekday(today) + 7) % 7 || 7;
  return addDays(today, diff);
}

/** Reads date words from the end or anywhere in the text: today, tomorrow, weekday names, "in 3 days", an ISO date. */
function takeDate(text, today) {
  const rules = [
    [/\b(on\s+)?(\d{4}-\d{2}-\d{2})\b/i, (m) => (isValidIso(m[2]) ? m[2] : null), (m) => `on ${m[2]}`],
    [/\b(today|tonight)\b/i, () => today, () => "today"],
    [/\btomorrow\b/i, () => addDays(today, 1), () => "tomorrow"],
    [/\byesterday\b/i, () => addDays(today, -1), () => "yesterday"],
    [/\bin\s+(\d{1,3})\s+days?\b/i, (m) => addDays(today, Number(m[1])), (m) => `in ${m[1]} days`],
    [/\bnext\s+week\b/i, () => addDays(today, 7), () => "next week"],
    [new RegExp(`\\b(on\\s+|next\\s+)?(${DAY_NAMES.join("|")})\\b`, "i"), (m) => nextWeekday(today, DAY_NAMES.indexOf(m[2].toLowerCase())), (m) => m[2].toLowerCase()]
  ];
  for (const [pattern, value, label] of rules) {
    const match = text.match(pattern);
    if (!match) continue;
    const date = value(match);
    if (!date) continue;
    return { date, word: label(match), rest: text.replace(match[0], " ").replace(/\s{2,}/g, " ").trim() };
  }
  return null;
}

function takeTime(text) {
  const match = text.match(/\b(?:at\s+)?([01]?\d|2[0-3])[:.]([0-5]\d)\b/i) || text.match(/\bat\s+([01]?\d|2[0-3])\s*(am|pm)?\b/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minutes = match[2] && /^\d+$/.test(match[2]) ? match[2] : "00";
  const meridiem = String(match[2] || "").toLowerCase();
  if (meridiem === "pm" && hour < 12) hour += 12;
  if (meridiem === "am" && hour === 12) hour = 0;
  return { time: `${String(hour).padStart(2, "0")}:${minutes}`, rest: text.replace(match[0], " ").replace(/\s{2,}/g, " ").trim() };
}

function takePriority(text) {
  const match = text.match(/(^|\s)(!{1,3}|!high|#high|urgent)(?=\s|$)/i);
  if (!match) return null;
  return { priority: "high", rest: text.replace(match[0], " ").replace(/\s{2,}/g, " ").trim() };
}

function tidy(text) {
  return text.replace(/^(remind me to|remind me|remember to)\s+/i, "").replace(/\s+(on|at|by)$/i, "").trim();
}

/**
 * @returns {{ kind, title, amount?, amountText?, date?, time?, priority, reasons: string[], empty?: boolean }}
 */
export function parseCapture(input, today, forcedKind = "") {
  let text = String(input || "").replace(/\s+/g, " ").trim();
  if (!text) return { kind: forcedKind || "task", title: "", priority: "normal", reasons: [], empty: true };
  const reasons = [];
  let kind = "";
  for (const [pattern, k] of PREFIXES) {
    if (pattern.test(text)) { kind = k; text = text.replace(pattern, ""); reasons.push(`Starts with “${k}:”`); break; }
  }

  let amount = null;
  let sign = "";
  if (!kind || kind === "expense" || kind === "income") {
    const leading = text.match(LEADING_AMOUNT);
    const trailingMatch = text.match(TRAILING_AMOUNT);
    // A bare whole number at the end ("Read chapter 5") stays text unless an expense: or income: prefix was typed;
    // decimals or a currency mark make it money.
    const trailing = trailingMatch && (kind || /[.,€]|eur/i.test(trailingMatch[3])) && !/\bat$/i.test(trailingMatch[1].trim()) ? trailingMatch : null;
    const only = !leading && !trailing && text.match(ONLY_AMOUNT);
    const parsed = trailing ? { sign: trailing[2], value: trailing[3], rest: trailing[1] }
      : leading ? { sign: leading[1], value: leading[2], rest: leading[3] }
        : only ? { sign: only[1], value: only[2], rest: "" } : null;
    const value = parsed && toAmount(parsed.value);
    const looksLikeDate = parsed && !parsed.sign && /^\d{4}$/.test(parsed.value.trim()) && Number(parsed.value) > 1900 && Number(parsed.value) < 2200;
    if (value && !looksLikeDate) {
      amount = value;
      sign = parsed.sign;
      text = parsed.rest.trim();
      if (!kind) {
        kind = sign === "+" ? "income" : "expense";
        reasons.push(sign === "+" ? "Starts with + and an amount" : "Contains an amount");
      }
    }
  }

  const priority = kind === "expense" || kind === "income" || kind === "journal" ? null : takePriority(text);
  if (priority) { text = priority.rest; reasons.push("Marked urgent with !"); }
  const when = takeDate(text, today);
  if (when) { text = when.rest; reasons.push(`Date word “${when.word}”`); }
  const clock = kind === "expense" || kind === "income" || kind === "journal" ? null : takeTime(text);
  if (clock) {
    text = clock.rest;
    if (!kind) { kind = "reminder"; reasons.push(`Has a time (${clock.time})`); }
  }
  if (!kind && /^(remind me|remember to)\b/i.test(text)) { kind = "reminder"; reasons.push("Starts with “remind me”"); }
  if (!kind) { kind = "task"; reasons.push("No amount or time, so it becomes a task"); }
  if (forcedKind && forcedKind !== kind) { kind = forcedKind; reasons.push("Type chosen by you"); }

  const title = tidy(text);
  const out = { kind, title, priority: priority ? "high" : "normal", reasons };
  if (amount) { out.amount = amount.minor; out.amountText = amount.text; }
  if (when) out.date = when.date;
  if (clock) out.time = clock.time;
  if (kind === "reminder" && !out.date) out.date = today;
  return out;
}

/** Checks a parsed capture before saving and returns the first problem, or "". */
export function captureProblem(parsed) {
  if (parsed.empty) return "Type something to capture.";
  if ((parsed.kind === "expense" || parsed.kind === "income") && !parsed.amount) return "Add an amount, for example “12.50 lunch”.";
  if (parsed.kind !== "expense" && parsed.kind !== "income" && !parsed.title) return "Add a few words describing it.";
  return "";
}
