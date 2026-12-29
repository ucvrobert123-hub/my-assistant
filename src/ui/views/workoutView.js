import { h } from "./shared.js";
import { button, line, section, act } from "./kit.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction } from "../components/overlay.js";
import { all } from "../../health/records.js";
import { emit } from "../../core/events.js";
import { run } from "../../core/db/client.js";
import { stamp } from "../../core/db/revision.js";

async function addProgram(id, { name, exercises }) {
  const list = exercises.split(",").map((x) => x.trim()).filter(Boolean);
  if (!name.trim() || !list.length) throw new Error("Enter a name and at least one exercise.");
  await run(["workout_programs"], "readwrite", (tx) => { tx.objectStore("workout_programs").add(stamp({ id, name: name.trim(), exercises: list, createdAt: new Date().toISOString() })); });
  emit("health.workout.updated", { id });
}

export async function startActiveSession(record) {
  await run(["workout_sessions"], "readwrite", (tx, done, fail) => {
    tx.objectStore("workout_sessions").getAll().onsuccess = (e) => {
      if ((e.target.result || []).some((row) => row.status === "active")) {
        return fail(new Error("A workout is already in progress."));
      }
      tx.objectStore("workout_sessions").add(stamp(record));
    };
  });
  emit("health.workout.updated", { id: record.id });
  return record;
}

export async function updateActiveSession(id, change) {
  let next;
  await run(["workout_sessions"], "readwrite", (tx, done, fail) => {
    tx.objectStore("workout_sessions").get(id).onsuccess = (e) => {
      const current = e.target.result;
      if (!current) return fail(new Error("Workout not found."));
      if (current.status !== "active") return fail(new Error("This workout is no longer in progress."));
      next = stamp(change(current));
      tx.objectStore("workout_sessions").put(next);
    };
  });
  emit("health.workout.updated", { id });
  return next;
}

export const workoutView = () => section(async (refresh) => {
  const [programs, sessions] = [await all("workout_programs"), await all("workout_sessions")];
  const active = sessions.find((s) => s.status === "active");
  const done = sessions.filter((s) => s.status === "completed").sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));

  const prMap = new Map();
  for (const s of done) {
    for (const set of s.sets || []) {
      const kg = Number(String(set.weight || "0").replace(",", "."));
      if (kg > 0 && (!prMap.has(set.exercise) || kg > prMap.get(set.exercise))) prMap.set(set.exercise, kg);
    }
  }

  const parts = [button("Add program", () => formSheet("Add program",
    [input("name", "Program name"), input("exercises", "Exercises, comma separated")], addProgram, refresh))];

  if (active) {
    const elapsedMin = Math.max(1, Math.round((Date.now() - Date.parse(active.startedAt || active.date)) / 60000));
    const finish = (status) => act(refresh, () => updateActiveSession(active.id, (fresh) => ({ ...fresh, status, finishedAt: new Date().toISOString(), durationMin: elapsedMin })));
    parts.push(h("h2", { className: "section-heading", textContent: `In progress: ${active.name} (~${elapsedMin} min)` }),
      ...active.sets.map((s) => line(`${s.exercise}: ${s.reps} reps${s.weight ? `, ${s.weight} kg` : ""}`)),
      button("Record set", () => formSheet("Record set",
        [select("exercise", "Exercise", active.exercises.map((x) => [x, x])), input("reps", "Reps", "numeric"), input("weight", "Weight in kg, optional", "decimal")],
        async (_, d) => {
          if (!/^[1-9]\d*$/.test(d.reps) || !/^(\d+([.,]\d+)?)?$/.test(d.weight)) throw new Error("Enter whole reps and a valid weight.");
          await updateActiveSession(active.id, (fresh) => ({ ...fresh, sets: [...(fresh.sets || []), d] }));
        }, refresh)),
      button("Finish workout", finish("completed")),
      button("Cancel workout", async () => { if (await confirmAction("Cancel workout", "This session will be marked cancelled.", "Cancel workout")) await finish("cancelled")(); }));
  } else {
    parts.push(...programs.map((p) => line(`${p.name}: ${p.exercises.join(", ")}`, button("Start", act(refresh, () =>
      startActiveSession({ id: crypto.randomUUID(), name: p.name, exercises: [...p.exercises], sets: [], status: "active", startedAt: new Date().toISOString(), date: new Date().toLocaleDateString("en-CA") }))))));
  }

  if (prMap.size) {
    parts.push(h("h2", { className: "section-heading", textContent: "Personal Records (max kg)" }),
      ...[...prMap.entries()].map(([ex, kg]) => line(ex, h("strong", { textContent: `${kg} kg` }))));
  }

  parts.push(h("h2", { className: "section-heading", textContent: `History (${done.length})` }),
    ...done.map((s) => h("div", { className: "row", "data-search-record": `workout:${s.id}` }, h("span", { textContent: `${s.date}, ${s.name}: ${s.sets.length} sets${s.durationMin ? ` (${s.durationMin} min)` : ""}` }))));
  return parts;
});
