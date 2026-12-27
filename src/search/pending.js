let pending = null;

export function queueSearchOpen(kind, id) {
  pending = { kind, id };
}

export function peekSearchOpen() {
  return pending;
}

export function takeSearchOpen(kinds) {
  if (!pending) return null;
  if (kinds && !kinds.includes(pending.kind)) return null;
  const next = pending;
  pending = null;
  return next;
}

export function bindSearchOpen(node, refresh) {
  const handler = () => {
    if (document.body.contains(node)) refresh();
  };
  window.addEventListener("search-open", handler);
  const halt = () => window.removeEventListener("search-open", handler);
  node.addEventListener("view-stop", halt);
  return halt;
}

export function emitSearchOpen() {
  window.dispatchEvent(new CustomEvent("search-open"));
}
