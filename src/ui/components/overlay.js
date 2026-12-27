import { h } from "../views/shared.js";

export function openOverlay(title, content, onClose) {
  const x = h("button", { type: "button", className: "btn", textContent: "✕", ariaLabel: "Close" });
  const dialog = h("dialog", { className: "overlay", ariaLabel: title },
    h("div", { className: "overlay__body stack" },
      h("div", { className: "overlay__handle" }),
      h("div", { className: "row" }, h("h2", { className: "panel__title", textContent: title }), x), content));
  const opener = document.activeElement;
  let closing = false;
  const close = (value) => {
    if (closing) return;
    closing = true;
    dialog.classList.add("is-closing");
    removeEventListener("hashchange", dismiss);
    setTimeout(() => { dialog.close(); dialog.remove(); if (!document.querySelector("dialog.overlay")) document.body.style.overflow = ""; opener?.focus?.(); onClose?.(value); }, 180);
  };
  const dismiss = () => close();
  x.onclick = dismiss;
  dialog.onclick = (e) => { if (e.target === dialog) close(); };
  dialog.oncancel = (e) => { e.preventDefault(); close(); };
  addEventListener("hashchange", dismiss);
  document.body.append(dialog);
  document.body.style.overflow = "hidden";
  dialog.showModal();
  return close;
}

export const confirmAction = (title, message, label) => new Promise((resolve) => {
  const yes = h("button", { type: "button", className: "btn btn--danger", textContent: label });
  const close = openOverlay(title, h("div", { className: "stack" }, h("p", { textContent: message }), yes), (v) => resolve(v === true));
  yes.onclick = () => close(true);
});

export function toast(message, type = "ok") {
  let region = document.querySelector(".toasts");
  if (!region) document.body.append((region = h("div", { className: "toasts", role: "status" })));
  const item = h("div", { className: `toast toast--${type}`, textContent: message });
  region.append(item);
  setTimeout(() => item.remove(), 4000);
}
