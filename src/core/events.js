const listeners = new Map();
const seen = new Set();
let depth = 0;

export function on(type, handler) {
  const list = listeners.get(type) || [];
  list.push(handler);
  listeners.set(type, list);
  return () => listeners.set(type, (listeners.get(type) || []).filter((fn) => fn !== handler));
}

export function emit(type, payload = {}) {
  const id = payload.id || payload.eventId;
  if (id) {
    const key = `${type}:${id}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (seen.size > 400) seen.clear();
  }
  if (depth > 8) return;
  depth += 1;
  try {
    for (const handler of listeners.get(type) || []) handler(payload);
    for (const handler of listeners.get("*") || []) handler({ type, ...payload });
  } finally {
    depth -= 1;
  }
}
