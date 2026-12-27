import { on } from "./events.js";

export function bindLive(node, refresh, { ignoreNotifications = true } = {}) {
  let timer = 0;
  const stop = on("*", (payload) => {
    if (ignoreNotifications && String(payload.type || "").startsWith("notification.")) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (document.body.contains(node)) refresh();
    }, 60);
  });
  const halt = () => {
    clearTimeout(timer);
    stop();
  };
  node.addEventListener("view-stop", halt);
  return halt;
}

export function stopLive(root) {
  root?.querySelectorAll?.(".view .stack, .view, .stack")?.forEach?.((node) => {
    node.dispatchEvent(new Event("view-stop"));
  });
  root?.dispatchEvent?.(new Event("view-stop"));
}
