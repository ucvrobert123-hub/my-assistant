import { on, onRemoteChange } from "./events.js";

const localDay = () => new Date().toLocaleDateString("en-CA");

/**
 * Redraws `node` after any data change in this tab or another tab, and when the app
 * comes back into view on a new calendar day, so figures for "today" never go stale.
 */
export function bindLive(node, refresh, { ignoreNotifications = true } = {}) {
  let timer = 0;
  let day = localDay();
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!document.body.contains(node)) { halt(); return; }
      day = localDay();
      refresh();
    }, 60);
  };
  const stop = on("*", (payload) => {
    if (ignoreNotifications && String(payload.type || "").startsWith("notification.")) return;
    schedule();
  });
  const stopRemote = onRemoteChange(schedule);
  const onVisible = () => { if (document.visibilityState === "visible" && localDay() !== day) schedule(); };
  document.addEventListener("visibilitychange", onVisible);
  function halt() {
    clearTimeout(timer);
    stop();
    stopRemote();
    document.removeEventListener("visibilitychange", onVisible);
  }
  node.addEventListener("view-stop", halt);
  return halt;
}

export function stopLive(root) {
  root?.querySelectorAll?.(".view .stack, .view, .stack")?.forEach?.((node) => {
    node.dispatchEvent(new Event("view-stop"));
  });
  root?.dispatchEvent?.(new Event("view-stop"));
}
