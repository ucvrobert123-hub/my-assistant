import { h } from "../views/shared.js";
import { formatRange, formatMonth, isValidIso } from "../../progress/dates.js";

const iso = (d) => d.toLocaleDateString("en-CA");
export function periodRange(unit, anchor) {
  const y = anchor.getFullYear(), m = anchor.getMonth(), d = anchor.getDate();
  if (unit === "year") return [iso(new Date(y, 0, 1, 12)), iso(new Date(y, 11, 31, 12))];
  if (unit === "month") return [iso(new Date(y, m, 1, 12)), iso(new Date(y, m + 1, 0, 12))];
  const monday = d - ((anchor.getDay() + 6) % 7);
  return [iso(new Date(y, m, monday, 12)), iso(new Date(y, m, monday + 6, 12))];
}

export function periodPicker(onChange) {
  let anchor = new Date();
  const unit = h("select", { className: "field period__unit", ariaLabel: "Period type" },
    ...["month", "week", "year", "custom"].map((v) => h("option", { value: v, textContent: v[0].toUpperCase() + v.slice(1) })));
  const from = h("input", { type: "date", className: "field", ariaLabel: "From", value: iso(anchor) });
  const to = h("input", { type: "date", className: "field", ariaLabel: "To", value: iso(anchor) });
  const label = h("strong", { className: "period__label", ariaLive: "polite" });
  const range = () => (unit.value === "custom" ? [from.value, to.value] : periodRange(unit.value, anchor));
  const button = (text, onclick, aria) => h("button", { type: "button", className: "btn", textContent: text, onclick, ...(aria && { ariaLabel: aria }) });
  const move = (step) => {
    const y = anchor.getFullYear(), m = anchor.getMonth(), d = anchor.getDate();
    anchor = unit.value === "week" ? new Date(y, m, d + 7 * step, 12) : unit.value === "month" ? new Date(y, m + step, 1, 12) : new Date(y + step, 0, 1, 12);
    update();
  };
  const steps = h("div", { className: "period__steps" }, button("‹", () => move(-1), "Previous period"), button("Now", () => { anchor = new Date(); update(); }, "Current period"), button("›", () => move(1), "Next period"));
  const custom = h("div", { className: "period__custom" }, from, to);
  function update() {
    custom.hidden = unit.value !== "custom";
    steps.hidden = !custom.hidden;
    custom.style.display = custom.hidden ? "none" : "";
    steps.style.display = steps.hidden ? "none" : "";
    const [a, b] = range();
    label.textContent = !isValidIso(a) || !isValidIso(b) ? "Choose both dates"
      : unit.value === "month" ? formatMonth(a) : unit.value === "year" ? a.slice(0, 4) : formatRange(a, b);
    onChange();
  }
  unit.onchange = from.onchange = to.onchange = update;
  queueMicrotask(update);
  return { element: h("div", { className: "period" }, unit, steps, custom, label), range };
}
