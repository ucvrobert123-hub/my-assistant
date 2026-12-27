import { h } from "./shared.js";
import { button, line, section, act } from "./kit.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction } from "../components/overlay.js";
import { all, save } from "../../health/records.js";

async function addProgram(id, { name, exercises }) {
  const list = exercises.split(",").map((x) => x.trim()).filter(Boolean);
  if (!name.trim() || !list.length) throw new Error("Enter a name and at least one exercise.");
  await save("workout_programs", { id, name: name.trim(), exercises: list });
}

export const workoutView = () => section(async (refresh) => {
  const [programs, sessions] = [await all("workout_programs"), await all("workout_sessions")];
  const active = sessions.find((s) => s.status === "active");
  const parts = [button("Add program", () => formSheet("Add program",
    [input("name", "Program name"), input("exercises", "Exercises, comma separated")], addProgram, refresh))];
  if (active) {
    const finish = (status) => act(refresh, () => save("workout_sessions", { ...active, status, finishedAt: new Date().toISOString() }));
    parts.push(h("h2", { className: "section-heading", textContent: `In progress: ${active.name}` }),
      ...active.sets.map((s) => line(`${s.exercise}: ${s.reps} reps${s.weight ? `, ${s.weight} kg` : ""}`)),
      button("Record set", () => formSheet("Record set",
        [select("exercise", "Exercise", active.exercises.map((x) => [x, x])), input("reps", "Reps", "numeric"), input("weight", "Weight in kg, optional", "decimal")],
        async (_, d) => {
          if (!/^[1-9]\d*$/.test(d.reps) || !/^(\d+([.,]\d+)?)?$/.test(d.weight)) throw new Error("Enter whole reps and a valid weight.");
          const fresh = (await all("workout_sessions")).find((s) => s.id === active.id);
          await save("workout_sessions", { ...fresh, sets: [...fresh.sets, d] });
        }, refresh)),
      button("Finish workout", finish("completed")),
      button("Cancel workout", async () => { if (await confirmAction("Cancel workout", "This session will be marked cancelled.", "Cancel workout")) await finish("cancelled")(); }));
  } else {
    parts.push(...programs.map((p) => line(`${p.name}: ${p.exercises.join(", ")}`, button("Start", act(refresh, () =>
      save("workout_sessions", { id: crypto.randomUUID(), name: p.name, exercises: [...p.exercises], sets: [], status: "active", date: new Date().toLocaleDateString("en-CA") }))))));
  }
  const done = sessions.filter((s) => s.status === "completed").sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  parts.push(h("h2", { className: "section-heading", textContent: `History (${done.length})` }), ...done.map((s) => line(`${s.date}, ${s.name}: ${s.sets.length} sets`)));
  return parts;
});
