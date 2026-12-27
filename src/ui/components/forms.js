import { h } from "../views/shared.js";
import { openOverlay, toast } from "./overlay.js";

export const input = (name, label, mode = "text") =>
  h("input", { name, placeholder: label, ariaLabel: label, inputMode: mode, className: "field", autocomplete: "off" });

export const select = (name, label, options) =>
  h("select", { name, className: "field", ariaLabel: label },
    ...options.map(([value, text]) => h("option", { value, textContent: text })));

export function formSheet(title, fields, action, done) {
  const id = crypto.randomUUID();
  const error = h("p", { role: "alert", className: "warning" });
  const saveBtn = h("button", { type: "submit", className: "btn btn--primary", textContent: "Save" });
  const form = h("form", { className: "stack" }, ...fields, error, saveBtn);
  const close = openOverlay(title, form);
  form.onsubmit = async (event) => {
    event.preventDefault();
    saveBtn.disabled = true;
    error.textContent = "";
    // Build payload directly from both FormData and direct field refs so date/custom inputs never drop
    const data = Object.fromEntries(new FormData(form));
    for (const el of form.querySelectorAll("input, select, textarea")) {
      const k = el.name || el.getAttribute("name");
      if (k && (data[k] === undefined || data[k] === "")) data[k] = el.value;
    }
    try { await action(id, data); }
    catch (e) { error.textContent = e.message; saveBtn.disabled = false; return; }
    close();
    toast("Saved.");
    await done?.();
  };
}
