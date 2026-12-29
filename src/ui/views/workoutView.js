import { h } from "./shared.js";
import { button, line, section, act } from "./kit.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction } from "../components/overlay.js";
import { all } from "../../health/records.js";
import { emit } from "../../core/events.js";
import { run } from "../../core/db/client.js";
import { assertCurrent, stamp } from "../../core/db/revision.js";
import { isValidIso } from "../../progress/dates.js";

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

function cleanSet(set) {
  const exercise = String(set.exercise || "").trim();
  const reps = String(set.reps || "").trim();
  const weight = String(set.weight || "").trim();
  if (!exercise) throw new Error("Enter the exercise for each set.");
  if (!/^[1-9]\d*$/.test(reps) || !/^(\d+([.,]\d+)?)?$/.test(weight)) throw new Error("Enter whole reps and a valid weight.");
  return { exercise, reps, weight };
}

export async function correctCompletedSession(id, input, loaded) {
  let next;
  await run(["workout_sessions"], "readwrite", (tx, done, fail) => {
    tx.objectStore("workout_sessions").get(id).onsuccess = (e) => {
      const current = e.target.result;
      try {
        if (!current) return fail(new Error("Workout not found."));
        if (current.status !== "completed") return fail(new Error("Only a finished workout can be corrected."));
        assertCurrent(current, loaded, "workout");
        const name = String(input.name ?? current.name ?? "").trim();
        if (!name) return fail(new Error("Enter a workout name."));
        const date = input.date ?? current.date;
        if (!isValidIso(date || "")) return fail(new Error("Choose a valid date."));
        const durationText = input.durationMin == null || input.durationMin === "" ? "" : String(input.durationMin).trim();
        if (durationText && !/^[1-9]\d*$/.test(durationText)) return fail(new Error("Enter the duration in whole minutes."));
        const source = Array.isArray(input.sets) ? input.sets : current.sets || [];
        if (source.length !== (current.sets || []).length) return fail(new Error("Set history stays until you delete the workout."));
        next = stamp({
          ...current,
          name,
          date,
          durationMin: durationText ? Number(durationText) : current.durationMin,
          sets: source.map(cleanSet)
        });
        tx.objectStore("workout_sessions").put(next);
      } catch (error) {
        fail(error);
      }
    };
  });
  emit("health.workout.updated", { id });
  return next;
}

export async function deleteCompletedSession(id, loaded) {
  await run(["workout_sessions"], "readwrite", (tx, done, fail) => {
    tx.objectStore("workout_sessions").get(id).onsuccess = (e) => {
      try {
        const current = e.target.result;
        if (!current) return fail(new Error("Workout not found."));
        if (current.status !== "completed") return fail(new Error("Only a finished workout can be deleted here."));
        assertCurrent(current, loaded, "workout");
        tx.objectStore("workout_sessions").delete(id);
      } catch (error) {
        fail(error);
      }
    };
  });
  emit("health.workout.updated", { id });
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

  const correctWorkout = (session) => {
    const name = Object.assign(input("name", "Workout name"), { value: session.name || "" });
    const date = Object.assign(h("input", { type: "date", name: "date", className: "field", ariaLabel: "Date" }), { value: session.date || "" });
    const duration = Object.assign(input("durationMin", "Duration in minutes, optional", "numeric"), { value: session.durationMin ? String(session.durationMin) : "" });
    const setFields = (session.sets || []).flatMap((set, index) => [
      Object.assign(input(`exercise-${index}`, `Set ${index + 1} exercise`), { value: set.exercise || "" }),
      Object.assign(input(`reps-${index}`, `Set ${index + 1} reps`, "numeric"), { value: set.reps || "" }),
      Object.assign(input(`weight-${index}`, `Set ${index + 1} weight in kg, optional`, "decimal"), { value: set.weight || "" })
    ]);
    formSheet("Correct workout", [name, date, duration, ...setFields], async (_, values) => {
      const sets = (session.sets || []).map((_, index) => ({
        exercise: values[`exercise-${index}`],
        reps: values[`reps-${index}`],
        weight: values[`weight-${index}`]
      }));
      await correctCompletedSession(session.id, { name: values.name, date: values.date, durationMin: values.durationMin, sets }, session);
    }, refresh);
  };
  parts.push(h("h2", { className: "section-heading", textContent: `History (${done.length})` }),
    ...done.map((s) => h("div", { className: "row", "data-search-record": `workout:${s.id}` },
      h("span", { textContent: `${s.date}, ${s.name}: ${s.sets.length} sets${s.durationMin ? ` (${s.durationMin} min)` : ""}` }),
      h("div", { className: "inline" },
        button("Correct", () => correctWorkout(s)),
        button("Delete", async () => {
          if (!(await confirmAction("Delete workout", "This removes the finished workout and its recorded sets.", "Delete"))) return;
          await deleteCompletedSession(s.id, s);
          await refresh();
        })))));
  return parts;
});
