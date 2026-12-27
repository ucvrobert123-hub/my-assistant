export const BASE_CURRENCY = "EUR";
export const CURRENCIES = [["EUR", "EUR"]];
export const HISTORICAL_CURRENCIES = new Set(["EUR", "RON"]);

export function isCurrency(code) {
  return code === BASE_CURRENCY;
}

export function isKnownCurrency(code) {
  return HISTORICAL_CURRENCIES.has(code);
}

export function parseAmount(text) {
  let raw = String(text ?? "").trim().replace(/\s/g, "").replace(/^€/, "").replace(/€$/i, "");
  if (!raw) throw new Error("Enter an amount such as 12.50 or 12,50.");
  if (raw.startsWith("-") || raw.startsWith("+")) throw new Error("Enter an amount such as 12.50 or 12,50.");

  const lastComma = raw.lastIndexOf(",");
  const lastDot = raw.lastIndexOf(".");
  let whole = raw;
  let frac = "";

  if (lastComma >= 0 && lastDot >= 0) {
    const dec = Math.max(lastComma, lastDot);
    whole = raw.slice(0, dec).replace(/[.,]/g, "");
    frac = raw.slice(dec + 1);
  } else if (lastComma >= 0 || lastDot >= 0) {
    const sep = lastComma >= 0 ? "," : ".";
    const at = lastComma >= 0 ? lastComma : lastDot;
    const after = raw.slice(at + 1);
    const before = raw.slice(0, at);
    if (!/^\d+$/.test(after) || !/^[\d.,]+$/.test(before)) {
      throw new Error("Enter an amount such as 12.50 or 12,50.");
    }
    if (after.length <= 2) {
      whole = before.replace(/[.,]/g, "");
      frac = after;
    } else if (after.length === 3 && before.replace(/[.,]/g, "").length > 0) {
      whole = raw.replace(/[.,]/g, "");
      frac = "";
    } else {
      throw new Error("Enter an amount such as 12.50 or 12,50.");
    }
    if (raw.split(sep).length > 2 && after.length === 3) {
      whole = raw.replace(/[.,]/g, "");
      frac = "";
    }
  }

  if (!/^\d+$/.test(whole) || (frac && !/^\d{1,2}$/.test(frac))) {
    throw new Error("Enter an amount such as 12.50 or 12,50.");
  }
  const v = BigInt(whole) * 100n + BigInt((frac || "").padEnd(2, "0"));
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
