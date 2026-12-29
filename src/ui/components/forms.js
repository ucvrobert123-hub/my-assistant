import { h } from "../views/shared.js";
import { openOverlay, toast } from "./overlay.js";
import { beginFormGuard, endFormGuard, isConflictMessage, readRestoreId } from "../../core/db/revision.js";

export const input = (name, label, mode = "text") =>
  h("input", { name, placeholder: label, ariaLabel: label, inputMode: mode, className: "field", autocomplete: "off" });

export const select = (name, label, options) =>
  h("select", { name, className: "field", ariaLabel: label },
    ...options.map(([value, text]) => h("option", { value, textContent: text })));

export function labeled(field, label = field.getAttribute("aria-label") || field.placeholder || "") {
  return h("label", { className: "field-wrap" }, h("span", { className: "field-label", textContent: label }), field);
}

export function formSheet(title, fields, action, done, { reload } = {}) {
  const id = crypto.randomUUID();
  const error = h("p", { role: "alert", className: "warning" });
  const reloadBtn = h("button", { type: "button", className: "btn", textContent: "Load latest record", hidden: true });
  const saveBtn = h("button", { type: "submit", className: "btn btn--primary", textContent: "Save" });
  const form = h("form", { className: "stack form-sheet" },
    h("div", { className: "stack form-sheet__fields" }, ...fields.map((field) => labeled(field)), error),
    h("div", { className: "form-sheet__actions" }, reloadBtn, saveBtn)
  );
  const restoreReady = readRestoreId();
  const close = openOverlay(title, form, undefined, { kind: "form" });
  reloadBtn.onclick = async () => {
    close();
    if (reload) await reload();
    else await done?.();
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    saveBtn.disabled = true;
    saveBtn.classList.add("is-loading");
    saveBtn.setAttribute("aria-busy", "true");
    saveBtn.textContent = "Saving…";
    error.textContent = "";
    reloadBtn.hidden = true;
    const data = Object.fromEntries(new FormData(form));
    for (const el of form.querySelectorAll("input, select, textarea")) {
      const k = el.name || el.getAttribute("name");
      if (k && (data[k] === undefined || data[k] === "")) data[k] = el.value;
    }
    beginFormGuard(await restoreReady);
    try { await action(id, data); }
    catch (e) {
      error.textContent = e.message;
      reloadBtn.hidden = !isConflictMessage(e.message);
      for (const el of form.querySelectorAll("input, select, textarea")) el.setAttribute("aria-invalid", "true");
      saveBtn.disabled = false;
      saveBtn.classList.remove("is-loading");
      saveBtn.removeAttribute("aria-busy");
      saveBtn.textContent = "Save";
      return;
    } finally {
      endFormGuard();
    }
    close();
    toast("Saved.");
    await done?.();
  };
}
