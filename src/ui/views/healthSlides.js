import { h } from "./shared.js";
import { totals, NUTRIENTS } from "../../health/nutrition.js";
import { svgSparkline } from "../components/kit_signature.js";

const row = (a, b) => h("div", { className: "row" }, h("span", { textContent: a }), h("strong", { textContent: b }));
const empty = (msg) => h("div", { className: "empty-state", textContent: msg });
const show = (v) => Math.round(v / 10) / 10;

export function weightJourneySlides(profile, weights) {
  if (!weights.length) {
    return [{ title: "Weight Journey", render: () => [empty("No weight measurements recorded yet.")] }];
  }
  const sorted = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  const first = sorted[0], latest = sorted.at(-1);
  const diff = (latest.kg - first.kg).toFixed(1);
  const desired = profile?.desired != null ? `${profile.desired} kg` : "Not configured";
  const chart = svgSparkline(sorted.map((w) => w.kg));

  return [
    { title: "1. Latest Weight", render: () => [h("p", { className: "figure", textContent: `${latest.kg} kg` }), row("Date", latest.date)] },
    { title: "2. First Measurement", render: () => [h("p", { className: "figure", textContent: `${first.kg} kg` }), row("Date", first.date)] },
    { title: "3. Change & Target", render: () => [row("Net change", `${diff >= 0 ? "+" : ""}${diff} kg`), row("Desired target", desired)] },
    { title: "4. Weight progress chart", render: () => chart ? [chart, row("Measurements", String(sorted.length))] : [empty("Add a second measurement to draw the chart.")] },
    { title: "5. Recent Log", render: () => sorted.slice(-8).reverse().map((w) => row(w.date, `${w.kg} kg${w.waist ? ` · ${w.waist} cm` : ""}`)) }
  ];
}

export function nutritionSlides(logs, targets, dateStr) {
  const dayLogs = logs.filter((l) => l.date === dateStr);
  const sum = totals(dayLogs);
  const byKey = (k) => {
    const t = targets?.[k];
    const v = show(sum[k].value);
    return t ? `${v} / ${show(t)}` : `${v} (no target set)`;
  };
  const end = new Date(`${dateStr}T12:00`);
  const weekRows = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(end); d.setDate(d.getDate() - i);
    const iso = d.toLocaleDateString("en-CA");
    const k = totals(logs.filter((l) => l.date === iso)).kcal;
    return row(iso, `${show(k.value)} kcal`);
  });

  return [
    { title: "1. Calories", render: () => [h("p", { className: "figure", textContent: `${show(sum.kcal.value)} kcal` }), row("Target", targets?.kcal ? `${show(targets.kcal)} kcal` : "Not configured")] },
    { title: "2. Protein", render: () => [h("p", { className: "figure", textContent: byKey("protein") })] },
    { title: "3. Carbohydrates", render: () => [h("p", { className: "figure", textContent: byKey("carbs") })] },
    { title: "4. Fat", render: () => [h("p", { className: "figure", textContent: byKey("fat") })] },
    { title: "5. Weekly Trend", render: () => weekRows },
    { title: "6. Meals and history", render: () => dayLogs.length ? dayLogs.map((l) => row(`${l.meal}: ${l.name}`, `${l.quantity / 100} g`)) : [empty("No meals logged for this day.")] },
    { title: "7. Summary", render: () => [row("Entries today", String(dayLogs.length)), ...NUTRIENTS.slice(0, 4).map(([k, label]) => row(label, byKey(k)))] }
  ];
}

export function fitnessSlides(programs, sessions) {
  const done = sessions.filter((s) => s.status === "completed").sort((a, b) => String(b.finishedAt || "").localeCompare(String(a.finishedAt || "")));
  return [
    { title: "1. Recorded Workouts", render: () => [h("p", { className: "figure", textContent: String(done.length) }), row("Programs", String(programs.length))] },
    { title: "2. Programs", render: () => programs.length ? programs.map((p) => row(p.name, `${p.exercises.length} exercises`)) : [empty("No workout programs created yet.")] },
    { title: "3. Session History", render: () => done.length ? done.slice(0, 8).map((s) => row(`${s.date} · ${s.name}`, `${s.sets.length} sets${s.durationMin ? ` · ${s.durationMin} min` : ""}`)) : [empty("No completed workouts yet.")] }
  ];
}

export function healthOverviewSlides({ profile, weights, mealLogs, targets, programs, sessions, goals }) {
  const today = new Date().toLocaleDateString("en-CA");
  return [
    { title: "1. Current profile", render: () => profile ? [row("Age", String(profile.age)), row("Height", `${profile.height} cm`), row("Goal", profile.goal || "Not set"), row("Desired weight", profile.desired ? `${profile.desired} kg` : "Not set")] : [empty("No health profile saved yet.")] },
    ...weightJourneySlides(profile, weights),
    ...nutritionSlides(mealLogs, targets, today),
    ...fitnessSlides(programs, sessions),
    { title: "Health goals", render: () => goals.length ? goals.map((g) => row(g.name, [g.target, g.unit, g.status].filter(Boolean).join(" · ") || g.category)) : [empty("No personal health goals yet.")] }
  ];
}
