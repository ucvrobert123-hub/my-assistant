import { all, save } from "../health/records.js";

export const OWNER_RECORD_ID = "owner";
export const DEFAULT_OWNER_NAME = "Robert";

export function resolveOwner(meta = []) {
  const existing = (meta || []).find((row) => row.id === OWNER_RECORD_ID);
  const storedName = String(existing?.name || "").trim();
  return {
    id: OWNER_RECORD_ID,
    name: storedName || DEFAULT_OWNER_NAME,
    kind: "owner",
    createdAt: existing?.createdAt || null,
    existed: Boolean(existing),
    needsWrite: !existing || !storedName
  };
}

export async function ensureOwner() {
  const resolved = resolveOwner(await all("meta"));
  if (!resolved.needsWrite) return resolved;
  const record = {
    id: OWNER_RECORD_ID,
    name: DEFAULT_OWNER_NAME,
    kind: "owner",
    createdAt: resolved.createdAt || new Date().toISOString()
  };
  await save("meta", record);
  return { ...record, existed: resolved.existed, needsWrite: false };
}

export function paintOwner(name = DEFAULT_OWNER_NAME) {
  const label = String(name || DEFAULT_OWNER_NAME).trim() || DEFAULT_OWNER_NAME;
  for (const el of document.querySelectorAll("[data-owner-name]")) {
    el.textContent = label;
  }
}
