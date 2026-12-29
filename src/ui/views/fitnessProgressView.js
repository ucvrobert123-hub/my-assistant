import { h } from "./shared.js";
import { button, line } from "./kit.js";
import { input, formSheet } from "../components/forms.js";
import { confirmAction } from "../components/overlay.js";
import { all } from "../../health/records.js";
import { listMeasures, saveMeasure, deleteMeasure } from "../../health/measures.js";
import { addDays, localToday, presetRange } from "../../progress/dates.js";
import { loadHabitData } from "../../progress/habits.js";
import { summarize, formatRate, indexCompletions } from "../../progress/consistency.js";
import { svgSparkline } from "../components/kit_signature.js";
import { bindLive } from "../../core/live.js";
import { bindSearchOpen, takeSearchOpen } from "../../search/pending.js";

function windowCount(sessions, from, to) {
  return sessions.filter((s) => s.status === "completed" && s.date >= from && s.date <= to).length;
}

export function fitnessProgressView() {
  const body = h("div", { className: "stack" });
  const draw = async () => {
    const today = localToday();
    const [meta, sessions, habitData] = await Promise.all([all("meta"), all("workout_sessions"), loadHabitData()]);
    const weights = meta.filter((m) => m.id.startsWith("weight:")).sort((a, b) => a.date.localeCompare(b.date));
    const profile = meta.find((m) => m.id === "profile");
    const measures = await listMeasures();
    const [recentFrom, recentTo] = presetRange("30d", today);
    const prevFrom = addDays(today, -59);
    const prevTo = addDays(today, -30);
    const parts = [
      h("p", { className: "kpi-sub", textContent: "This view reads weight, workouts and habits already stored. A quiet week is only a quiet week. Nothing here judges a missed day." }),
      h("div", { className: "stat-grid" },
        h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: "Workouts, last 30 days" }), h("strong", { className: "kpi-value", textContent: String(windowCount(sessions, recentFrom, recentTo)) })),
        h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: "Workouts, previous 30 days" }), h("strong", { className: "kpi-value", textContent: String(windowCount(sessions, prevFrom, prevTo)) }))
      )
    ];
    const storedHabits = habitData.habits.filter((habit) => habit.status !== "archived");
    parts.push(h("h2", { className: "section-heading", textContent: "Habits, last 30 days" }));
    if (!storedHabits.length) {
      parts.push(h("p", { className: "kpi-sub", textContent: "There are no habits." }));
    } else {
      const habitSessions = storedHabits.reduce((sum, habit) => sum + summarize(habit, habitData.completions, recentFrom, recentTo, today).sessions, 0);
      parts.push(h("div", { className: "stat-grid" },
        h("div", { className: "stat-card" },
          h("span", { className: "kpi-sub", textContent: "Habit sessions, last 30 days" }),
          h("strong", { className: "kpi-value", textContent: String(habitSessions) }))
      ));
      for (const habit of storedHabits) {
        const summary = summarize(habit, indexCompletions(habitData.completions, habit.id), recentFrom, recentTo, today);
        const rateText = summary.rate == null ? `— · ${formatRate(summary)}` : formatRate(summary);
        const paused = habit.status === "paused" ? " Paused." : "";
        parts.push(line(`${habit.name}: ${summary.sessions} stored ${summary.sessions === 1 ? "session" : "sessions"} in the last 30 days. ${rateText}${paused}`));
      }
    }
    if (weights.length > 1) parts.push(svgSparkline(weights.map((w) => w.kg)));
    if (weights.length) {
      const latest = weights.at(-1);
      const first = weights[0];
      parts.push(line(`Weight from ${first.date}: ${first.kg} kg to ${latest.date}: ${latest.kg} kg`));
      if (profile?.desired) parts.push(line(`Desired weight on the profile: ${profile.desired} kg`));
    } else parts.push(h("p", { className: "kpi-sub", textContent: "No weight recorded yet. Record weight on the Profile tab." }));

    const done = sessions.filter((s) => s.status === "completed").sort((a, b) => b.date.localeCompare(a.date));
    parts.push(h("h2", { className: "section-heading", textContent: "Training history" }));
    if (!done.length) parts.push(h("p", { className: "kpi-sub", textContent: "No completed workouts yet. Start one on the Workouts tab." }));
    for (const session of done.slice(0, 12)) {
      const sets = (session.sets || []).map((set) => `${set.exercise || "Exercise"} ${set.reps || 0}×${set.weight || 0} kg`).join(", ");
      parts.push(line(`${session.date}: ${session.name || "Workout"}${session.durationMin ? `, ${session.durationMin} min` : ""}${sets ? ` — ${sets}` : ""}`));
    }

    parts.push(h("h2", { className: "section-heading", textContent: "Body measurements" }));
    const measureFields = (row) => {
      const name = input("name", "Name, such as Waist");
      const value = input("value", "Value", "decimal");
      const unit = input("unit", "Unit", "text");
      const date = Object.assign(h("input", { type: "date", name: "date", className: "field", ariaLabel: "Date" }), { value: row?.date || today });
      const note = input("note", "Note, optional");
      if (row) {
        name.value = row.name || "";
        value.value = String(row.value ?? "");
        unit.value = row.unit || "cm";
        note.value = row.note || "";
      }
      return [name, value, unit, date, note];
    };
    parts.push(button("Add measurement", () => formSheet("Add measurement", measureFields(), async (_, values) => saveMeasure("", { ...values, unit: values.unit || "cm" }), draw)));
    if (!measures.length) parts.push(h("p", { className: "kpi-sub", textContent: "No measurements yet." }));
    for (const row of measures.slice(0, 20)) {
      parts.push(h("div", { className: "row", "data-search-record": `measure:${row.id}` },
        h("span", { textContent: `${row.date}: ${row.name} ${row.value} ${row.unit}` }),
        h("div", { className: "inline" },
          button("Edit", () => formSheet("Edit measurement", measureFields(row), async (_, values) => saveMeasure(row.id, { ...values, unit: values.unit || "cm", createdAt: row.createdAt }, row), draw)),
          button("Delete", async () => {
            if (!(await confirmAction("Delete measurement", "This removes only this measurement.", "Delete"))) return;
            await deleteMeasure(row.id, row);
            await draw();
          }))));
    }
    parts.push(h("p", { className: "kpi-sub", textContent: "Progress photos stay in the Journal, which already keeps images on this device. Habits stay on the Habits screen." }));
    body.replaceChildren(...parts);
    const pending = takeSearchOpen(["measure"]);
    if (pending) {
      const hit = body.querySelector(`[data-search-record="measure:${pending.id}"]`);
      hit?.scrollIntoView({ block: "center" });
      hit?.classList.add("is-search-hit");
    }
  };
  const reload = () => draw().catch((e) => body.replaceChildren(h("p", { className: "warning", textContent: e.message })));
  reload();
  bindLive(body, reload);
  bindSearchOpen(body, reload);
  return body;
}
