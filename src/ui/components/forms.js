import { h } from "../views/shared.js";
import { openOverlay, toast } from "./overlay.js";

export const input = (name, label, mode = "text") => h("input", { name, placeholder: label, ariaLabel: label, inputMode: mode, className: "field", autocomplete: "off" });
export const select = (name, label, options) => h("select", { name, className: "field", ariaLabel: label },
  ...options.map(([value, text]) => h("option", { value, textContent: text })));

export function formSheet(title, fields, action, done) {
  const id = crypto.randomUUID();
  const error = h("p", { role: "alert", className: "warning" });
  const save = h("button", { className: "btn", textContent: "Save" });
  const form = h("form", { className: "stack" }, ...fields, error, save);
  const close = openOverlay(title, form);
  form.onsubmit = async (event) => {
    event.preventDefault();
    save.disabled = true;
    error.textContent = "";
    try { await action(id, Object.fromEntries(new FormData(form))); }
    catch (e) { error.textContent = e.message; save.disabled = false; return; }
    close();
    toast("Saved.");
    await done();
  };
}
