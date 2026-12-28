const listeners = new Map();
let depth = 0;
let channel = null;
try { channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("my-assistant-data") : null; } catch { channel = null; }

export function on(type, handler) {
  const list = listeners.get(type) || [];
  list.push(handler);
  listeners.set(type, list);
  return () => listeners.set(type, (listeners.get(type) || []).filter((fn) => fn !== handler));
}

export function emit(type, payload = {}) {
  if (depth > 8) return;
  depth += 1;
  try {
    for (const handler of listeners.get(type) || []) handler(payload);
    for (const handler of listeners.get("*") || []) handler({ type, ...payload });
  } finally {
    depth -= 1;
  }
  // Other tabs only redraw their screens. Rules and notifications stay with the tab that wrote.
  if (channel && !String(type).startsWith("notification.")) {
    try { channel.postMessage({ type }); } catch { /* payload not cloneable; the type alone is enough */ }
  }
}

/** Calls `handler` when another tab of this app changed stored records. */
export function onRemoteChange(handler) {
  if (!channel) return () => {};
  const listener = (event) => handler(event.data || {});
  channel.addEventListener("message", listener);
  return () => channel.removeEventListener("message", listener);
}
