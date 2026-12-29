import { h } from "../views/shared.js";
import { openOverlay } from "../components/overlay.js";
import { presetRange, formatRange, isValidIso } from "../../progress/dates.js";
import { beginFormGuard, endFormGuard, isConflictMessage, readRestoreId } from "../../core/db/revision.js";

/** Like `replaceChildren`, but skips null, false and empty children instead of printing them. */
export const setChildren = (node, ...children) =>
  node.replaceChildren(...children.flat().filter((c) => c != null && c !== false && c !== ""));

export const field = (label, control, hint = "") =>
  h("label", { className: "field-wrap" }, h("span", { className: "field-label", textContent: label }), control,
    hint ? h("span", { className: "kpi-sub", textContent: hint }) : null);

export const textInput = (name, value = "", attrs = {}) =>
  h("input", { name, className: "field", value: value ?? "", autocomplete: "off", ...attrs });

export const dateInput = (name, value = "", attrs = {}) =>
  h("input", { type: "date", name, className: "field", value: value || "", ...attrs });

export const textArea = (name, value = "", attrs = {}) =>
  h("textarea", { name, className: "field", value: value ?? "", ...attrs });

export function selectInput(name, options, value = "", attrs = {}) {
  const el = h("select", { name, className: "field", ...attrs },
    ...options.map(([v, text]) => h("option", { value: String(v), textContent: text })));
  el.value = String(value ?? options[0]?.[0] ?? "");
  return el;
}

/** A group of checkboxes inside a fieldset; `value()` returns the checked values. */
export function checkboxGroup(legend, options, selected = []) {
  const chosen = new Set(selected.map(String));
  const boxes = options.map(([v, text]) => {
    const box = h("input", { type: "checkbox", value: String(v), checked: chosen.has(String(v)) });
    return { box, row: h("label", { className: "check-chip" }, box, h("span", { textContent: text })) };
  });
  const element = h("fieldset", { className: "field-wrap check-group" },
    h("legend", { className: "field-label", textContent: legend }),
    h("div", { className: "check-group__items" }, ...boxes.map((b) => b.row)));
  return { element, value: () => boxes.filter((b) => b.box.checked).map((b) => b.box.value) };
}

/**
 * Overlay form in the same style as the app's form sheets. `submit` receives nothing and
 * reads its own controls. Errors stay visible inside the sheet and keep the input.
 */
export function sheetForm(title, rows, submit, { saveLabel = "Save", onSaved, reload } = {}) {
  const error = h("p", { role: "alert", className: "warning" });
  const reloadBtn = h("button", { type: "button", className: "btn", textContent: "Load latest record", hidden: true });
  const save = h("button", { type: "submit", className: "btn btn--primary", textContent: saveLabel });
  const form = h("form", { className: "stack form-sheet", noValidate: true },
    h("div", { className: "stack form-sheet__fields" }, ...rows, error),
    h("div", { className: "form-sheet__actions" }, reloadBtn, save));
  const restoreReady = readRestoreId();
  const close = openOverlay(title, form, undefined, { kind: "form" });
  reloadBtn.onclick = async () => {
    close();
    if (reload) await reload();
    else await onSaved?.();
  };
  // Start typing straight away: the first text field gets focus instead of the close button.
  form.querySelector(".form-sheet__fields :is(input:not([type]), input[type=text], input[type=search], textarea)")?.focus({ preventScroll: true });
  form.onsubmit = async (event) => {
    event.preventDefault();
    save.disabled = true;
    save.classList.add("is-loading");
    save.setAttribute("aria-busy", "true");
    error.textContent = "";
    reloadBtn.hidden = true;
    beginFormGuard(await restoreReady);
    try {
      const result = await submit();
      close();
      await onSaved?.(result);
    } catch (e) {
      error.textContent = e.message;
      reloadBtn.hidden = !isConflictMessage(e.message);
      save.disabled = false;
      save.classList.remove("is-loading");
      save.removeAttribute("aria-busy");
    } finally {
      endFormGuard();
    }
  };
  return close;
}

export const tone = (name) => h("span", { className: `tone-dot tone-dot--${name || "accent"}`, ariaHidden: "true" });

export const chip = (text, extra = "") => h("span", { className: `chip${extra ? ` ${extra}` : ""}`, textContent: text });

export function statCard(label, value, detail = "", href = "") {
  const children = [
    h("span", { className: "kpi-sub", textContent: label }),
    h("strong", { className: `kpi-value kpi-value--compact${/[a-z]{3}/i.test(value) ? " kpi-value--text" : ""}`, textContent: value }),
    detail ? h("span", { className: "kpi-sub", textContent: detail }) : null
  ];
  return href ? h("a", { className: "stat-card", href }, ...children) : h("div", { className: "stat-card" }, ...children);
}

/**
 * Small accessible bar chart. Each bar carries its own label and value in text,
 * so the chart is readable without colour or hover.
 */
export function barChart(bars, { max, caption = "", format = String } = {}) {
  const top = max ?? Math.max(1, ...bars.map((b) => b.value || 0));
  return h("figure", { className: "bar-chart" },
    h("div", { className: "bar-chart__bars" }, ...bars.map((b) => h("div", {
      className: `bar-chart__bar${b.muted ? " bar-chart__bar--muted" : ""}`,
      title: `${b.label}: ${format(b.value)}${b.note ? ` · ${b.note}` : ""}`
    },
      h("span", { className: "bar-chart__value", textContent: b.display ?? (b.value ? format(b.value) : "") }),
      h("span", { className: "bar-chart__fill", style: `height:${Math.round(((b.value || 0) / top) * 100)}%` }),
      h("span", { className: "bar-chart__label", textContent: b.short || b.label })
    ))),
    caption ? h("figcaption", { className: "kpi-sub", textContent: caption }) : null);
}

/** Preset period buttons plus a custom range. Calls `onChange([from, to], preset)`. */
export function rangePicker(today, onChange, initial = "30d", initialRange = null) {
  let preset = initial;
  const presets = [["7d", "7 days"], ["30d", "30 days"], ["90d", "90 days"], ["12m", "12 months"], ["custom", "Custom"]];
  const [startFrom, startTo] = initialRange || presetRange("30d", today);
  const from = dateInput("from", startFrom, { ariaLabel: "From" });
  const to = dateInput("to", startTo, { ariaLabel: "To" });
  const label = h("p", { className: "kpi-sub" });
  const bar = h("div", { className: "tab-bar", role: "group", ariaLabel: "Period" });
  const custom = h("div", { className: "range-custom" }, field("From", from), field("To", to));
  const range = () => (preset === "custom" ? [from.value, to.value] : presetRange(preset, today));
  const paint = () => {
    bar.replaceChildren(...presets.map(([id, text]) => h("button", {
      type: "button", className: "btn", textContent: text, "aria-pressed": String(id === preset),
      onclick: () => { preset = id; paint(); emit(); }
    })));
    custom.hidden = preset !== "custom";
    const [a, b] = range();
    label.textContent = isValidIso(a) && isValidIso(b) && a <= b ? formatRange(a, b) : "Choose a valid range.";
  };
  const emit = () => {
    const [a, b] = range();
    if (isValidIso(a) && isValidIso(b) && a <= b) onChange([a, b], preset);
  };
  from.onchange = to.onchange = () => { paint(); emit(); };
  paint();
  return { element: h("div", { className: "stack-xs" }, bar, custom, label), range, preset: () => preset };
}

export function progressBar(percent, label) {
  const value = Math.max(0, Math.min(100, Math.round(percent ?? 0)));
  return h("div", { className: "metric-bar" },
    h("div", { className: "metric-bar__track", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(value), ariaLabel: label || "Progress" },
      h("div", { className: "metric-bar__fill", style: `width:${value}%` })));
}

export const metaLine = (...parts) => h("p", { className: "kpi-sub", textContent: parts.filter(Boolean).join(" · ") });
