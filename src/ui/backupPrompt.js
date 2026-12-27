import { h } from "./views/shared.js";
import { openOverlay } from "./components/overlay.js";

export function askBackupPassword({ title = "Backup password", confirm = true, hint = "Use at least 8 characters. Keep this password with the file." } = {}) {
  return new Promise((resolve) => {
    const password = h("input", { type: "password", name: "password", className: "field", ariaLabel: "Password", autocomplete: confirm ? "new-password" : "current-password" });
    const again = confirm ? h("input", { type: "password", name: "confirm", className: "field", ariaLabel: "Confirm password", autocomplete: "new-password" }) : null;
    const error = h("p", { role: "alert", className: "warning" });
    const go = h("button", { type: "submit", className: "btn btn--primary", textContent: "Continue" });
    const cancel = h("button", { type: "button", className: "btn", textContent: "Cancel" });
    const form = h("form", { className: "stack" },
      h("p", { className: "kpi-sub", textContent: hint }),
      password,
      again,
      error,
      h("div", { className: "row" }, cancel, go)
    );
    const close = openOverlay(title, form, (value) => resolve(value || null), { kind: "form" });
    cancel.onclick = () => close(null);
    form.onsubmit = (event) => {
      event.preventDefault();
      if (password.value.length < 8) {
        error.textContent = "Use a password with at least 8 characters.";
        return;
      }
      if (confirm && password.value !== again.value) {
        error.textContent = "The two passwords do not match.";
        return;
      }
      close(password.value);
    };
  });
}
