import { FINANCE_ERROR_CODES, FinanceError } from "./errors.js";
import { SUPPORTED_CURRENCIES } from "./types.js";

export const CURRENCY_DECIMALS = Object.freeze({ RON: 2, EUR: 2 });
export const ROUNDING_MODES = Object.freeze({ HALF_AWAY_FROM_ZERO: "half_away_from_zero", DOWN: "down" });
const MAX_SAFE_BIG = BigInt(Number.MAX_SAFE_INTEGER);
const MIN_SAFE_BIG = BigInt(Number.MIN_SAFE_INTEGER);

export function assertCurrency(currency) {
  if (typeof currency !== "string") throw new FinanceError(FINANCE_ERROR_CODES.INVALID_CURRENCY, "Currency must be a string.");
  const normalized = currency.trim().toUpperCase();
  if (!SUPPORTED_CURRENCIES.includes(normalized)) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_CURRENCY, `Unsupported currency "${currency}".`);
  return normalized;
}

export function toBigIntMinor(value, fieldName = "amountMinor") {
  if (typeof value === "bigint") return value;
  if (typeof value === "number" && Number.isSafeInteger(value)) return BigInt(value);
  throw new FinanceError(FINANCE_ERROR_CODES.INVALID_AMOUNT, `${fieldName} must be a safe integer in minor units.`);
}

export function fromBigIntMinor(bigValue, fieldName = "amountMinor") {
  if (typeof bigValue !== "bigint") throw new FinanceError(FINANCE_ERROR_CODES.INVALID_AMOUNT, `${fieldName} must be a BigInt.`);
  if (bigValue > MAX_SAFE_BIG || bigValue < MIN_SAFE_BIG) throw new FinanceError(FINANCE_ERROR_CODES.OVERFLOW_MINOR, `${fieldName} overflow.`);
  return Number(bigValue);
}

export function assertPositiveMinorUnits(value, fieldName = "amountMinor") {
  const big = toBigIntMinor(value, fieldName);
  if (big <= 0n) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_AMOUNT, `${fieldName} must be > 0.`);
  return Number(big);
}

export function assertNonZeroMinorUnits(value, fieldName = "amountMinor") {
  const big = toBigIntMinor(value, fieldName);
  if (big === 0n) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_AMOUNT, `${fieldName} must not be 0.`);
  return Number(big);
}

export function assertNonNegativeMinorUnits(value, fieldName = "amountMinor") {
  const big = toBigIntMinor(value, fieldName);
  if (big < 0n) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_AMOUNT, `${fieldName} must be >= 0.`);
  return Number(big);
}

function gcdBigInt(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) { const t = x % y; x = y; y = t; }
  return x || 1n;
}

export function computeExactRate(fromMinor, fromCurrency, toMinor, toCurrency) {
  const fromBig = BigInt(assertPositiveMinorUnits(fromMinor, "fromAmountMinor"));
  const toBig = BigInt(assertPositiveMinorUnits(toMinor, "toAmountMinor"));
  const fromScale = 10n ** BigInt(CURRENCY_DECIMALS[assertCurrency(fromCurrency)] ?? 2);
  const toScale = 10n ** BigInt(CURRENCY_DECIMALS[assertCurrency(toCurrency)] ?? 2);
  const num = toBig * fromScale;
  const den = fromBig * toScale;
  const g = gcdBigInt(num, den);
  return `${(num / g).toString()}/${(den / g).toString()}`;
}

export function convertMoneyByRate(fromMinor, fromCurrency, toCurrency, exchangeRate, roundingMode = ROUNDING_MODES.HALF_AWAY_FROM_ZERO) {
  const fromCur = assertCurrency(fromCurrency);
  const toCur = assertCurrency(toCurrency);
  const fromBig = BigInt(assertPositiveMinorUnits(fromMinor, "fromAmountMinor"));
  const fromScale = 10n ** BigInt(CURRENCY_DECIMALS[fromCur] ?? 2);
  const toScale = 10n ** BigInt(CURRENCY_DECIMALS[toCur] ?? 2);
  const raw = String(exchangeRate ?? "").trim();
  const frac = /^(\d+)\/(\d+)$/.exec(raw);
  let rateNum, rateDen;
  if (frac) {
    rateNum = BigInt(frac[1]);
    rateDen = BigInt(frac[2]);
  } else {
    const dec = /^([+-])?(\d+)(?:\.(\d+))?$/.exec(raw);
    if (!dec) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_RATE, `Invalid rate "${exchangeRate}".`);
    const fracPart = dec[3] || "";
    rateNum = BigInt((dec[1] === "-" ? "-" : "") + dec[2] + fracPart);
    rateDen = 10n ** BigInt(fracPart.length);
  }
  if (rateNum <= 0n || rateDen <= 0n) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_RATE, "Rate must be positive.");
  const numerator = fromBig * toScale * rateNum;
  const denominator = fromScale * rateDen;
  let toBig = numerator / denominator;
  if (roundingMode === ROUNDING_MODES.HALF_AWAY_FROM_ZERO && (numerator % denominator) * 2n >= denominator) toBig += 1n;
  const toAmountMinor = fromBigIntMinor(toBig, "toAmountMinor");
  return {
    from: { amountMinor: Number(fromBig), currency: fromCur },
    to: { amountMinor: toAmountMinor, currency: toCur },
    rate: computeExactRate(Number(fromBig), fromCur, toAmountMinor, toCur)
  };
}

export function formatMinorToMajorString(amountMinor, currency) {
  const cur = assertCurrency(currency);
  const decimals = CURRENCY_DECIMALS[cur] ?? 2;
  const big = toBigIntMinor(amountMinor, "amountMinor");
  const sign = big < 0n ? "-" : "";
  const abs = big < 0n ? -big : big;
  const scale = 10n ** BigInt(decimals);
  return `${sign}${(abs / scale).toString()}.${(abs % scale).toString().padStart(decimals, "0")} ${cur}`;
}
