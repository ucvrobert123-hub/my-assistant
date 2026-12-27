import { h, view } from "./shared.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction, toast } from "../components/overlay.js";
import { foodLibrary, scanButton, foodForm, rank } from "./foodTools.js";
import { editMeal, NUTRIENTS, loadFood, logMeal, removeMeal, setTargets, totals } from "../../health/nutrition.js";

const button = (text, onclick) => h("button", { type: "button", className: "btn", textContent: text, onclick });
const heading = (text) => h("h2", { className: "section-heading", textContent: text });
const show = (v) => Math.round(v / 10) / 10;
const fields = () => NUTRIENTS.map(([k, label, unit]) => input(k, `${label} (${unit}), optional`, "decimal"));
const day = (date) => date.toLocaleDateString("en-CA");

export const foodView = {
  id: "health", label: "Health", title: "Health — My Assistant",
  render() {
    const picker = h("input", { type: "date", className: "field", ariaLabel: "Diary date", value: day(new Date()) });
    const body = h("div", { className: "stack" });
    async function refresh() {
      const { foods, meal_logs: logs, meta } = await loadFood();
      const targets = meta.find((m) => m.id === "nutrition_targets") || {};
      const today = logs.filter((l) => l.date === picker.value);
      const sum = totals(today);
      const progress = NUTRIENTS.map(([k, label, unit]) => {
        const { value, unknown } = sum[k], target = targets[k];
        const text = `${label}: ${unknown ? "at least " : ""}${show(value)}${target ? ` of ${show(target)}` : ""} ${unit}${target && value > target ? " (over target)" : ""}`;
        const el = h("div", {}, h("p", { textContent: text }));
        if (target) el.append(h("progress", { max: target, value: Math.min(value, target), ariaLabel: label }));
        return el;
      });
      const diary = ["Breakfast", "Lunch", "Dinner", "Snacks"].flatMap((meal) => {
        const mine = today.filter((l) => l.meal === meal);
        return mine.length ? [heading(meal), ...mine.map((l) => h("div", { className: "row" },
          h("span", { textContent: `${l.name}, ${l.quantity / 100} g${l.estimate ? " (estimate)" : ""}` }),
          button("Edit", () => {
            const grams = input("grams", "Quantity (g)", "decimal"), kind = select("meal", "Meal", ["Breakfast", "Lunch", "Dinner", "Snacks"].map((m) => [m, m]));
            grams.value = l.quantity / 100; kind.value = l.meal;
            formSheet("Edit entry", [grams, kind], (_, d) => editMeal(l, d), refresh);
          }),
          button("Remove", async () => {
            if (!(await confirmAction("Remove entry", `Remove ${l.name} from this day?`, "Remove"))) return;
            try { await removeMeal(l.id); toast("Entry removed."); await refresh(); }
            catch (e) { toast(e.message, "error"); }
          })))] : [];
      });
      // Week: the selected day and the six before it.
      const end = new Date(`${picker.value}T12:00`);
      const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(end); d.setDate(d.getDate() - i); return day(d); })
        .map((d) => [d, logs.filter((l) => l.date === d)]).filter(([, l]) => l.length)
        .map(([d, l]) => { const k = totals(l).kcal; return h("div", { className: "row" }, h("span", { textContent: d }), h("strong", { textContent: `${k.unknown ? "at least " : ""}${show(k.value)} kcal` })); });

      const actions = [button("Add food", () => foodForm(refresh)), scanButton(refresh),
      button("Daily targets", () => formSheet("Daily targets", fields(), setTargets, refresh))];
      if (foods.length) actions.unshift(button("Log meal", () => formSheet("Log meal",
        [select("foodId", "Food", rank(foods, logs).map((f) => [f.id, f.name])),
          select("meal", "Meal", ["Breakfast", "Lunch", "Dinner", "Snacks"].map((m) => [m, m])), input("grams", "Quantity (g)", "decimal")],
        (id, d) => logMeal(id, { ...d, date: picker.value }), refresh)));
      body.replaceChildren(...actions, ...progress, ...(diary.length ? diary : [h("p", { textContent: "Nothing logged for this day." })]),
        heading("Last 7 days"), ...week, heading("My foods"), foodLibrary(foods, refresh));
    }
    const reload = () => refresh().catch((e) => body.replaceChildren(h("p", { textContent: `Storage error: ${e.message}` })));
    picker.onchange = reload;
    reload();
    return view("Health", heading("Food & Nutrition"), picker, body);
  }
};
