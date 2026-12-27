export function requireId(record) {
  if (!record || typeof record.id !== "string" || !record.id.trim()) {
    throw new Error("Cannot save a record without an id.");
  }
  return record;
}

export function putRecord(store, record) {
  store.put(requireId(record));
}

export function addRecord(store, record) {
  store.add(requireId(record));
}
