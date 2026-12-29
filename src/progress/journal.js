import { run } from "../core/db/client.js";
import { putRecord } from "../core/db/record.js";
import { assertCurrent } from "../core/db/revision.js";
import { readStores, cleanText, parseNumber, parseTags, clampImportance, nowStamp, newId, emit, foldText, matchesWords } from "./store.js";
import { addDays, addMonths, isoDateOf, localToday, monthStart, requireIso } from "./dates.js";

export const ENTRY_TYPES = [
  ["achievement", "Achievement"],
  ["reflection", "Personal reflection"],
  ["financial", "Financial progress"],
  ["health", "Health and fitness"],
  ["career", "Career progress"],
  ["learning", "Learning and skills"],
  ["life_event", "Important life event"],
  ["challenge", "Challenge overcome"],
  ["note", "General note"]
];
const TYPE_IDS = new Set(ENTRY_TYPES.map(([id]) => id));
export const typeLabel = (id) => ENTRY_TYPES.find(([v]) => v === id)?.[1] || "General note";

export const LINK_KINDS = ["milestone", "habit", "savings", "goal", "transaction"];
const MAX_IMAGE_CHARS = 1_500_000;

/**
 * Notes written before Personal OS live in `meta` as `journal:*`. They are shown as
 * General notes without being rewritten. Editing one moves it into `journal_entries`
 * under the same id, in the same transaction that removes the old row.
 */
export function fromLegacy(row) {
  return {
    id: row.id,
    title: row.title || "Untitled note",
    description: row.body || "",
    type: "note",
    category: "",
    eventDate: row.date || isoDateOf(row.updatedAt) || "",
    createdAt: row.updatedAt || "",
    updatedAt: row.updatedAt || "",
    tags: Array.isArray(row.tags) ? row.tags : [],
    importance: 0,
    value: null,
    unit: "",
    links: [],
    mood: row.mood || "",
    legacy: true
  };
}

export const isLegacyJournal = (row) => typeof row?.id === "string" && row.id.startsWith("journal:");

export async function loadEntries() {
  const { journal_entries: entries, meta } = await readStores(["journal_entries", "meta"]);
  return sortEntries([...entries, ...meta.filter(isLegacyJournal).map(fromLegacy)]);
}

export function sortEntries(entries) {
  return [...entries].sort((a, b) =>
    String(b.eventDate).localeCompare(String(a.eventDate)) || String(b.createdAt).localeCompare(String(a.createdAt)));
}

function validLinks(links) {
  if (!Array.isArray(links)) return [];
  const seen = new Set();
  return links.filter((link) => {
    if (!LINK_KINDS.includes(link?.kind) || typeof link.id !== "string" || !link.id) return false;
    const key = `${link.kind}:${link.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map(({ kind, id }) => ({ kind, id }));
}

function validImage(image) {
  if (!image) return null;
  if (typeof image.dataUrl !== "string" || !image.dataUrl.startsWith("data:image/")) throw new Error("The attached image could not be read.");
  if (image.dataUrl.length > MAX_IMAGE_CHARS) throw new Error("The image is too large. Choose a smaller photo.");
  return { dataUrl: image.dataUrl, width: Number(image.width) || 0, height: Number(image.height) || 0, name: cleanText(image.name, 120) };
}

/** Validates form input into a journal record. Only the title is required. */
export function buildEntry(input, existing = null, today = localToday()) {
  const title = cleanText(input.title, 200);
  if (!title) throw new Error("Enter a title.");
  const type = TYPE_IDS.has(input.type) ? input.type : (existing?.type || "note");
  // An edit never moves an entry to today just because the date field was left empty.
  const eventDate = requireIso(String(input.eventDate || existing?.eventDate || today).trim(), "event date");
  const stamp = nowStamp();
  const record = {
    id: existing?.id || newId("pj"),
    title,
    description: cleanText(input.description, 20000),
    type,
    category: cleanText(input.category, 60),
    eventDate,
    createdAt: existing?.createdAt || stamp,
    updatedAt: existing?.updatedAt && stamp <= existing.updatedAt ? new Date(Date.parse(existing.updatedAt) + 1).toISOString() : stamp,
    tags: parseTags(input.tags ?? existing?.tags ?? []),
    importance: clampImportance(input.importance ?? existing?.importance ?? 0),
    value: parseNumber(input.value ?? "", "the value"),
    unit: cleanText(input.unit, 24),
    links: validLinks(input.links ?? existing?.links ?? []),
    image: validImage(input.image === undefined ? existing?.image : input.image)
  };
  if (existing?.mood) record.mood = existing.mood;
  if (!record.image) delete record.image;
  return record;
}

export async function saveEntry(input, existing = null) {
  const record = buildEntry(input, existing);
  const stores = existing?.legacy ? ["journal_entries", "meta"] : ["journal_entries"];
  await run(stores, "readwrite", (tx, done, fail) => {
    const write = () => {
      putRecord(tx.objectStore("journal_entries"), record);
      if (existing?.legacy) tx.objectStore("meta").delete(existing.id);
    };
    if (!existing) return write();
    tx.objectStore(existing.legacy ? "meta" : "journal_entries").get(existing.id).onsuccess = (e) => {
      const current = e.target.result;
      if (!current) return fail(new Error("Journal entry not found."));
      try { assertCurrent(current, existing, "journal entry"); }
      catch (error) { return fail(error); }
      write();
    };
  });
  emit("progress.journal.updated", { id: record.id });
  return record;
}

export async function deleteEntry(entry) {
  if (!entry?.id) throw new Error("Journal entry not found.");
  const storeName = entry.legacy ? "meta" : "journal_entries";
  await run([storeName], "readwrite", (tx, done, fail) => {
    const store = tx.objectStore(storeName);
    store.get(entry.id).onsuccess = (e) => {
      try { assertCurrent(e.target.result, entry, "journal entry"); }
      catch (error) { fail(error); return; }
      store.delete(entry.id);
    };
  });
  emit("progress.journal.updated", { id: entry.id });
}

/** Replaces the links of one entry, e.g. when a milestone is linked from its detail view. */
export async function setEntryLinks(entry, links) {
  return saveEntry({ ...entry, links }, entry);
}

export function filterEntries(entries, { q = "", type = "all", category = "all", from = "", to = "", minImportance = 0 } = {}) {
  const query = foldText(q.trim());
  return entries.filter((e) =>
    (type === "all" || e.type === type) &&
    (category === "all" || (e.category || "") === category) &&
    (!from || e.eventDate >= from) &&
    (!to || e.eventDate <= to) &&
    (e.importance || 0) >= minImportance &&
    (!query || matchesWords([e.title, e.description, e.category, typeLabel(e.type), ...(e.tags || [])].join(" "), query)));
}

export const categoriesOf = (entries) =>
  [...new Set(entries.map((e) => e.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));

/** Counts and highlights derived only from stored entries. */
export function journalInsights(entries, today = localToday()) {
  const month = today.slice(0, 7);
  const since90 = addDays(today, -89);
  const recent = entries.filter((e) => e.eventDate >= since90 && e.eventDate <= today);
  const byType = new Map();
  for (const e of recent) byType.set(e.type, (byType.get(e.type) || 0) + 1);
  const months = [];
  for (let i = 11; i >= 0; i -= 1) {
    const key = addMonths(monthStart(today), -i).slice(0, 7);
    months.push({ month: key, count: 0 });
  }
  const monthIndex = new Map(months.map((m, i) => [m.month, i]));
  for (const e of entries) {
    const i = monthIndex.get(String(e.eventDate).slice(0, 7));
    if (i != null) months[i].count += 1;
  }
  return {
    total: entries.length,
    thisMonth: entries.filter((e) => String(e.eventDate).startsWith(month) && e.eventDate <= today).length,
    last30: entries.filter((e) => e.eventDate >= addDays(today, -29) && e.eventDate <= today).length,
    topTypes: [...byType.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([type, count]) => ({ type, label: typeLabel(type), count })),
    achievements: entries.filter((e) => e.type === "achievement" && e.eventDate <= today)
      .sort((a, b) => (b.importance || 0) - (a.importance || 0) || b.eventDate.localeCompare(a.eventDate)).slice(0, 5),
    lifeEvents: entries.filter((e) => ["life_event", "challenge"].includes(e.type) && e.eventDate <= today).slice(0, 5),
    months
  };
}

/** Downscales a photo in the browser so attachments stay small inside IndexedDB and backups. */
export async function readImageFile(file, maxSide = 1024) {
  if (!file) return null;
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("The image could not be read."));
      el.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d").drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
    if (dataUrl.length > MAX_IMAGE_CHARS) throw new Error("The image is too large. Choose a smaller photo.");
    return { dataUrl, width, height, name: file.name };
  } finally {
    URL.revokeObjectURL(url);
  }
}
