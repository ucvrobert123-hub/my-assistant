import { run } from "../core/db/client.js";
import { emit } from "../core/events.js";

/** Reads several stores in one readonly transaction so the snapshot is consistent. */
export function readStores(names) {
  return run(names, "readonly", (tx, done, fail) => {
    const out = {};
    let left = names.length;
    for (const name of names) {
      const req = tx.objectStore(name).getAll();
      req.onsuccess = () => {
        out[name] = req.result || [];
        if (--left === 0) done(out);
      };
      req.onerror = () => fail(req.error);
    }
  });
}

/** Reads every record of `store` whose `index` matches `key`. */
export function readByIndex(store, index, key) {
  return run([store], "readonly", (tx, done, fail) => {
    const req = tx.objectStore(store).index(index).getAll(key);
    req.onsuccess = () => done(req.result || []);
    req.onerror = () => fail(req.error);
  });
}

export function getRecord(store, id) {
  return run([store], "readonly", (tx, done, fail) => {
    const req = tx.objectStore(store).get(id);
    req.onsuccess = () => done(req.result || null);
    req.onerror = () => fail(req.error);
  });
}

/** Turns IndexedDB constraint errors into a readable message and re-throws everything else. */
export function friendly(error, duplicateMessage) {
  if (error?.name === "ConstraintError") return new Error(duplicateMessage || "This record already exists.");
  return error instanceof Error ? error : new Error(String(error));
}

let lastStamp = "";
export function nowStamp() {
  let next = new Date().toISOString();
  if (next <= lastStamp) next = new Date(Date.parse(lastStamp) + 1).toISOString();
  lastStamp = next;
  return next;
}

export const newId = (prefix) => `${prefix}:${crypto.randomUUID()}`;

/**
 * Lower-case text without accents, so "sanatate" finds "Sănătate". Romanian ș/ț are
 * written with a comma or a cedilla; both fold to s and t.
 */
export function foldText(value) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** True when every word of a folded query appears in the folded text, in any order. */
export function matchesWords(text, foldedQuery) {
  const haystack = foldText(text);
  return foldedQuery.split(/\s+/).every((word) => !word || haystack.includes(word));
}

export function cleanText(value, max = 4000) {
  return String(value ?? "").trim().slice(0, max);
}

/** Parses "12", "12.5" or "12,5". Empty input gives null. */
export function parseNumber(value, label = "value") {
  const text = String(value ?? "").trim().replace(/\s/g, "");
  if (!text) return null;
  const normalized = text.includes(",") && !text.includes(".") ? text.replace(",", ".") : text.replace(/,/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) throw new Error(`Enter a number for ${label}.`);
  const number = Number(normalized);
  if (!Number.isFinite(number)) throw new Error(`Enter a number for ${label}.`);
  return number;
}

export function parseTags(value) {
  const raw = Array.isArray(value) ? value : String(value ?? "").split(",");
  const seen = new Set();
  const tags = [];
  for (const item of raw) {
    const tag = String(item).trim().replace(/^#/, "").slice(0, 40);
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    tags.push(tag);
  }
  return tags.slice(0, 20);
}

export function clampImportance(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 3 ? n : 0;
}

export const IMPORTANCE = [[0, "Not set"], [1, "Low"], [2, "Medium"], [3, "High"]];
export const importanceLabel = (n) => IMPORTANCE.find(([v]) => v === n)?.[1] || "Not set";

export { emit };
