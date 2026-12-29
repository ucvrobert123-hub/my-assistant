import { h } from "./shared.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction, toast } from "../components/overlay.js";
import { foodLibrary, scanButton, foodForm, rank } from "./foodTools.js";
import { copyMeal, editMeal, NUTRIENTS, loadFood, logMeal, removeMeal, setTargets, totals } from "../../health/nutrition.js";
import { save } from "../../health/records.js";
import { bindSearchOpen, peekSearchOpen, takeSearchOpen } from "../../search/pending.js";
import { bindLive } from "../../core/live.js";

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
      const pendingMeal = peekSearchOpen();
      if (pendingMeal?.kind === "meal") {
        const meal = (await loadFood()).meal_logs.find((row) => row.id === pendingMeal.id);
        if (meal && picker.value !== meal.date) {
          picker.value = meal.date;
        }
      }
      const { foods, meal_logs: logs, meta } = await loadFood();
      const targets = meta.find((m) => m.id === "nutrition_targets") || {};
      const templates = meta.filter((m) => m.id.startsWith("meal_tpl:"));
      const today = logs.filter((l) => l.date === picker.value);
      const sum = totals(today);
      const progress = NUTRIENTS.map(([k, label, unit]) => {
        const { value, unknown } = sum[k], target = targets[k];
        const text = `${label}: ${unknown ? "at least " : ""}${show(value)}${target ? ` of ${show(target)}` : ""} ${unit}${target && value > target ? " (over target)" : ""}`;
        const el = h("div", { className: "metric-bar" }, h("p", { textContent: text }));
        if (target) el.append(h("progress", { max: target, value: Math.min(value, target), ariaLabel: label }));
        return el;
      });
      const diary = ["Breakfast", "Lunch", "Dinner", "Snacks", "Other"].flatMap((meal) => {
        const mine = today.filter((l) => l.meal === meal);
        return mine.length ? [heading(meal), ...mine.map((l) => h("div", { className: "row" },
          h("span", { textContent: `${l.name}, ${l.quantity / 100} g${l.estimate ? " (estimate)" : ""}` }),
          button("Repeat", async () => {
            try { await copyMeal(l, picker.value, l.meal); toast("Meal repeated."); await refresh(); }
            catch (e) { toast(e.message, "error"); }
          }),
          button("Save tpl", async () => {
            try {
              await save("meta", { id: `meal_tpl:${crypto.randomUUID()}`, name: l.name, meal: l.meal, quantity: l.quantity, estimate: l.estimate, per100: { ...l.per100 } });
              toast("Saved meal template.");
              await refresh();
            } catch (e) { toast(e.message, "error"); }
          }),
          h("button", { type: "button", className: "btn", textContent: "Edit", "data-search-edit": `meal:${l.id}`, onclick: () => {
            const grams = input("grams", "Quantity (g)", "decimal"), kind = select("meal", "Meal", ["Breakfast", "Lunch", "Dinner", "Snacks", "Other"].map((m) => [m, m]));
            grams.value = l.quantity / 100; kind.value = l.meal;
            formSheet("Edit entry", [grams, kind], (_, d) => editMeal(l, d), refresh);
          } }),
          button("Remove", async () => {
            if (!(await confirmAction("Remove entry", `Remove ${l.name} from this day?`, "Remove"))) return;
            try { await removeMeal(l.id, l); toast("Entry removed."); await refresh(); }
            catch (e) { toast(e.message, "error"); }
          })))] : [];
      });

      const monthKey = picker.value.slice(0, 7);
      const monthLogs = logs.filter((l) => l.date.startsWith(monthKey));
      const monthSum = totals(monthLogs);
      const monthPanel = h("div", { className: "panel" },
        heading(`Monthly nutrition (${monthKey})`),
        h("p", { textContent: `${monthLogs.length} entries · ${show(monthSum.kcal.value)} kcal · ${show(monthSum.protein.value)} g protein` })
      );

      const tplRows = templates.length ? [
        heading("Saved meals"),
        ...templates.map((t) => h("div", { className: "row" },
          h("span", { textContent: `${t.name} (${t.meal}, ${t.quantity / 100} g)` }),
          button("Log", async () => {
            try {
              await copyMeal({ ...t, meal: t.meal || "Other" }, picker.value, t.meal || "Other");
              toast("Logged saved meal.");
              await refresh();
            } catch (e) { toast(e.message, "error"); }
          })
        ))
      ] : [];

      const end = new Date(`${picker.value}T12:00`);
      const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(end); d.setDate(d.getDate() - i); return day(d); })
        .map((d) => [d, logs.filter((l) => l.date === d)]).filter(([, l]) => l.length)
        .map(([d, l]) => { const k = totals(l).kcal; return h("div", { className: "row" }, h("span", { textContent: d }), h("strong", { textContent: `${k.unknown ? "at least " : ""}${show(k.value)} kcal` })); });

      const actions = [button("Add food", () => foodForm(refresh)), scanButton(refresh),
        button("Daily targets", () => formSheet("Daily targets", fields(), (_, d) => setTargets(_, d, meta.find((m) => m.id === "nutrition_targets")), refresh))];
      if (foods.length) actions.unshift(button("Log meal", () => formSheet("Log meal",
        [select("foodId", "Food", rank(foods, logs).map((f) => [f.id, f.name])),
          select("meal", "Meal", ["Breakfast", "Lunch", "Dinner", "Snacks", "Other"].map((m) => [m, m])), input("grams", "Quantity (g)", "decimal")],
        (id, d) => logMeal(id, { ...d, date: picker.value }), refresh)));
      body.replaceChildren(h("div", { className: "row" }, ...actions), h("div", { className: "panel metric-bars" }, heading("Today"), ...progress), ...(diary.length ? diary : [h("p", { className: "empty-state", textContent: "Nothing logged for this day." })]),
        ...tplRows, monthPanel, heading("Last 7 days"), ...week, heading("My foods"), foodLibrary(foods, logs, refresh));
      const pending = takeSearchOpen(["meal", "food"]);
      if (pending) body.querySelector(`[data-search-edit="${pending.kind}:${pending.id}"]`)?.click();
    }
    const reload = () => refresh().catch((e) => body.replaceChildren(h("p", { textContent: `Storage error: ${e.message}` })));
    picker.onchange = reload;
    reload();
    const root = h("div", { className: "stack" }, heading("Food & Nutrition"), picker, body);
    bindSearchOpen(root, reload);
    bindLive(root, reload);
    return root;
  }
};
