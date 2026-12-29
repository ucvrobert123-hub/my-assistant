import { h } from "../views/shared.js";

const FOCUSABLE = "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])";

function focusables(root) {
  return [...root.querySelectorAll(FOCUSABLE)].filter((el) => !el.disabled && el.offsetParent !== null);
}

export function openOverlay(title, content, onClose, { kind } = {}) {
  const x = h("button", { type: "button", className: "btn overlay__close", textContent: "✕", ariaLabel: "Close" });
  const dialog = h("dialog", { className: kind ? `overlay overlay--${kind}` : "overlay", ariaLabel: title },
    h("div", { className: "overlay__body stack" },
      h("div", { className: "overlay__handle", ariaHidden: "true" }),
      h("div", { className: "row overlay__head" }, h("h2", { className: "panel__title", textContent: title }), x),
      content));
  const opener = document.activeElement;
  let closing = false;
  const close = (value) => {
    if (closing) return;
    closing = true;
    dialog.classList.add("is-closing");
    removeEventListener("hashchange", dismiss);
    dialog.removeEventListener("keydown", trap);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    setTimeout(() => {
      dialog.close();
      dialog.remove();
      if (!document.querySelector("dialog[open]")) document.body.style.overflow = "";
      opener?.focus?.();
      onClose?.(value);
    }, reduce ? 0 : 180);
  };
  const dismiss = () => close();
  const trap = (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (e.key !== "Tab") return;
    const items = focusables(dialog);
    if (!items.length) return;
    const first = items[0], last = items.at(-1);
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  x.onclick = dismiss;
  dialog.onclick = (e) => { if (e.target === dialog) close(); };
  dialog.oncancel = (e) => { e.preventDefault(); close(); };
  dialog.addEventListener("keydown", trap);
  addEventListener("hashchange", dismiss);
  document.body.append(dialog);
  document.body.style.overflow = "hidden";
  dialog.showModal();
  (focusables(dialog)[0] || x).focus();
  return close;
}

export const confirmAction = (title, message, label) => new Promise((resolve) => {
  const yes = h("button", { type: "button", className: "btn btn--danger", textContent: label });
  const no = h("button", { type: "button", className: "btn", textContent: "Cancel" });
  const close = openOverlay(title, h("div", { className: "stack" }, h("p", { textContent: message }), h("div", { className: "confirm-actions" }, no, yes)), (v) => resolve(v === true), { kind: "confirm" });
  yes.onclick = () => close(true);
  no.onclick = () => close(false);
});

const toastTimers = new WeakMap();

function scheduleToast(item, ttl) {
  const previous = toastTimers.get(item);
  if (previous) clearTimeout(previous);
  toastTimers.set(item, setTimeout(() => item.remove(), ttl));
}

export function toast(message, type = "ok", action = null) {
  let region = document.querySelector(".toasts");
  if (!region) document.body.append((region = h("div", { className: "toasts", role: "status", ariaLive: "polite" })));
  const ttl = type === "saving" ? 1600 : action?.run ? 7000 : 4000;
  if (!action?.run) {
    const same = [...region.children].find((node) => node.dataset.message === String(message) && node.dataset.type === type && !node.classList.contains("toast--action"));
    if (same) {
      scheduleToast(same, ttl);
      return () => same.remove();
    }
  }
  const item = h("div", { className: `toast toast--${type}` }, h("span", { textContent: message }));
  item.dataset.message = String(message);
  item.dataset.type = type;
  if (action?.run) {
    item.classList.add("toast--action");
    item.append(h("button", {
      type: "button", className: "toast__action", textContent: action.label || "Undo",
      onclick: async () => {
        item.remove();
        try { await action.run(); toast("Undone."); } catch (e) { toast(e.message, "error"); }
      }
    }));
  }
  region.append(item);
  while (region.children.length > 3) region.firstElementChild.remove();
  scheduleToast(item, ttl);
  return () => item.remove();
}

export function openMenu(title, items) {
  const list = h("div", { className: "stack context-menu" },
    ...items.map(([label, run, kind]) => h("button", {
      type: "button",
      className: kind === "danger" ? "btn btn--danger" : "btn",
      textContent: label,
      onclick: () => { close(); setTimeout(() => run?.(), 40); }
    }))
  );
  const close = openOverlay(title, list, undefined, { kind: "menu" });
  return close;
}
