export function requireId(record) {
  if (!record || typeof record.id !== "string" || !record.id.trim()) {
    throw new Error("Cannot save a record without an id.");
  }
  return record;
}

export function putRecord(store, record) {
  if (store.keyPath !== "id") {
    throw new Error(`Cannot save to "${store.name}": this database still uses key "${store.keyPath}". Reload after the update.`);
  }
  store.put(requireId(record));
}

export function addRecord(store, record) {
  if (store.keyPath !== "id") {
    throw new Error(`Cannot save to "${store.name}": this database still uses key "${store.keyPath}". Reload after the update.`);
  }
  store.add(requireId(record));
}
