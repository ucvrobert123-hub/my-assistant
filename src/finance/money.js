export const BASE_CURRENCY = "EUR";
export const CURRENCIES = [["EUR", "EUR"], ["RON", "RON"]];

export function isCurrency(code) {
  return CURRENCIES.some(([value]) => value === code);
}

export function parseAmount(text) {
  const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(String(text).trim());
  if (!m) throw new Error("Enter an amount like 12,50 (no thousands separators).");
  const v = BigInt(m[1]) * 100n + BigInt((m[2] || "").padEnd(2, "0"));
  if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("Amount is too large.");
  return Number(v);
}

export function formatAmount(minor, currency = BASE_CURRENCY) {
  const v = BigInt(minor), a = v < 0n ? -v : v;
  const num = `${a / 100n}.${String(a % 100n).padStart(2, "0")}`;
  const sign = v < 0n ? "-" : "";
  if (currency === "EUR") return `${sign}€${num}`;
  if (currency === "RON") return `${sign}${num} lei`;
  return `${sign}${num} ${currency}`;
}
