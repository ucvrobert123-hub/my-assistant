export const LOCALE = "en-GB";
export const LANGUAGE = "English";

export const todayIso = (date = new Date()) => date.toLocaleDateString("en-CA");

export function formatDate(value, options = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) {
  const date = value instanceof Date ? value : new Date(`${value}T12:00:00`);
  return date.toLocaleDateString(LOCALE, options);
}

export function formatTime(date = new Date()) {
  return date.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit" });
}

export function greetingForHour(hour) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
