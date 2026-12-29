import { h } from "./shared.js";
import { button, line, section } from "./kit.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction, toast } from "../components/overlay.js";
import { all, save, remove, add } from "../../health/records.js";
import { setTargets } from "../../health/nutrition.js";
import { ACTIVITY, calculate } from "../../health/metabolism.js";
import { emit } from "../../core/events.js";

export function localTodayIso(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDecimal(raw, min, max, label) {
  const cleaned = String(raw ?? "").trim().replace(",", ".");
  if (!cleaned) throw new Error(`${label} is required.`);
  if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(cleaned)) {
    throw new Error(`${label} must be a valid number.`);
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be greater than zero.`);
  }
  if (value < min || value > max) {
    throw new Error(`${label} must be between ${min} and ${max}.`);
  }
  return Math.round(value * 10) / 10;
}

function isValidCalendarDate(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

export function normalizeDate(raw, todayIso = localTodayIso()) {
  const s = String(raw ?? "").trim();
  if (!s) return todayIso;

  let year, month, day;
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else {
    const localMatch = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (!localMatch) {
      throw new Error("Invalid date format. Use YYYY-MM-DD or DD.MM.YYYY.");
    }
    day = Number(localMatch[1]);
    month = Number(localMatch[2]);
    year = Number(localMatch[3]);
  }

  if (!isValidCalendarDate(year, month, day)) {
    throw new Error("Invalid calendar date.");
  }

  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (iso > todayIso) {
    throw new Error("Future dates are not allowed.");
  }
  return iso;
}

async function saveProfile(_, d, loaded) {
  const record = {
    id: "profile",
    age: parseDecimal(d.age, 13, 120, "Age"),
    height: parseDecimal(d.height, 100, 250, "Height in cm"),
    sex: d.sex,
    activity: d.activity,
    goal: d.goal,
    pace: d.goal === "maintain" ? 0 : parseDecimal(d.pace, 0.1, 2, "Weekly pace in kg"),
    desired: String(d.desired ?? "").trim() ? parseDecimal(d.desired, 30, 300, "Desired weight") : null
  };
  if (loaded) await save("meta", record, loaded);
  else await add("meta", record);
  emit("health.profile.updated", { id: "profile" });
}

export async function saveWeightRecord(_, d, { readAll = all, writeRecord = save, addRecord = add, confirmOverwrite = confirmAction, todayIso, loaded = null } = {}) {
  const today = todayIso || localTodayIso();
  const date = normalizeDate(d?.date, today);
  const kg = parseDecimal(d?.kg, 30, 300, "Weight in kg");
  const waist = String(d?.waist ?? "").trim() ? parseDecimal(d.waist, 40, 250, "Waist in cm") : null;
  const id = `weight:${date}`;

  const existingRecords = await readAll("meta");
  const existing = existingRecords.find((m) => m.id === id);
  if (loaded && loaded.id !== id && existing) {
    const ok = await confirmOverwrite(
      "Update measurement",
      `An entry already exists for ${date} (${existing.kg} kg). Replace with ${kg} kg?`,
      "Replace"
    );
    if (!ok) throw new Error("Update cancelled.");
  } else if (!loaded && existing) {
    const ok = await confirmOverwrite(
      "Update measurement",
      `An entry already exists for ${date} (${existing.kg} kg). Replace with ${kg} kg?`,
      "Replace"
    );
    if (!ok) throw new Error("Update cancelled.");
  }

  const record = { id, date, kg, waist, createdAt: (loaded && loaded.id === id ? loaded.createdAt : existing?.createdAt) || new Date().toISOString() };
  if (loaded && loaded.id === id) await writeRecord("meta", record, loaded);
  else if (loaded && loaded.id !== id) {
    const { run } = await import("../../core/db/client.js");
    const { assertCurrent, stamp } = await import("../../core/db/revision.js");
    await run(["meta"], "readwrite", (tx, done, fail) => {
      const store = tx.objectStore("meta");
      store.get(loaded.id).onsuccess = (got) => {
        try { assertCurrent(got.target.result, loaded, "weight record"); }
        catch (error) { fail(error); return; }
        store.get(id).onsuccess = (target) => {
          try {
            const current = target.target.result;
            if (current) assertCurrent(current, existing || current, "weight record");
            store.delete(loaded.id);
            if (current) store.put(stamp({ ...record, createdAt: current.createdAt || record.createdAt }));
            else store.add(stamp(record));
          } catch (error) { fail(error); }
        };
      };
    });
  } else if (existing) await writeRecord("meta", record, existing);
  else await addRecord("meta", record);
  emit("health.weight.updated", { id });
  return record;
}

async function saveWeight(_, d, loaded) {
  return saveWeightRecord(_, d, { loaded });
}

function chart(weights) {
  const values = weights.map((w) => w.kg), min = Math.min(...values), span = Math.max(...values) - min || 1;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const path = document.createElementNS(svg.namespaceURI, "polyline");
  path.setAttribute("points", values.map((v, i) => `${(i / (values.length - 1)) * 300},${90 - ((v - min) / span) * 80}`).join(" "));
  svg.setAttribute("viewBox", "0 0 300 100");
  svg.setAttribute("class", "chart");
  svg.setAttribute("aria-label", "Weight trend");
  svg.append(path);
  return svg;
}

export const profileView = () => section(async (refresh) => {
  const meta = await all("meta");
  const profile = meta.find((m) => m.id === "profile");
  const weights = meta.filter((m) => m.id.startsWith("weight:")).sort((a, b) => a.date.localeCompare(b.date));
  const latest = weights.at(-1);

  const editProfile = () => {
    const fields = [input("age", "Age", "numeric"), input("height", "Height (cm)", "decimal"),
      select("sex", "Sex used by the formula", [["female", "Female"], ["male", "Male"]]), select("activity", "Activity level", ACTIVITY),
      select("goal", "Goal", [["maintain", "Maintain"], ["lose", "Lose weight"], ["gain", "Gain weight"]]),
      input("pace", "Weekly pace (kg), for lose or gain", "decimal"), input("desired", "Desired weight (kg), optional", "decimal")];
    if (profile) fields.forEach((f) => { if (profile[f.name] != null) f.value = profile[f.name]; });
    formSheet("Health profile", fields, (id, d) => saveProfile(id, d, profile), refresh);
  };
  const addWeight = (existing) => {
    const date = h("input", { type: "date", name: "date", className: "field", ariaLabel: "Date", value: existing?.date || localTodayIso() });
    const kg = input("kg", "Weight (kg)", "decimal");
    const waist = input("waist", "Waist (cm), optional", "decimal");
    if (existing) { kg.value = existing.kg; if (existing.waist) waist.value = existing.waist; }
    formSheet(existing ? "Edit weight" : "Record weight", [date, kg, waist], (id, d) => saveWeight(id, d, existing || null), refresh);
  };
  const parts = [button(profile ? "Edit profile" : "Set up profile", editProfile), button("Record weight", () => addWeight())];
  if (!weights.length) parts.push(h("p", { className: "empty-state", textContent: "No weight measurements yet. Record the first one to start the journey." }));
  else {
    const start = weights[0], change = (latest.kg - start.kg).toFixed(1);
    parts.push(h("div", { className: "panel" },
      h("h2", { className: "section-heading", textContent: "Weight journey" }),
      h("div", { className: "weight-hero" },
        h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: "Latest" }), h("strong", { className: "figure", textContent: `${latest.kg} kg` }), h("span", { className: "kpi-sub", textContent: latest.date })),
        h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: "Starting" }), h("strong", { className: "kpi-value", textContent: `${start.kg} kg` }), h("span", { className: "kpi-sub", textContent: start.date })),
        h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: "Change" }), h("strong", { className: "kpi-value", textContent: `${change > 0 ? "+" : ""}${change} kg` })),
        profile?.desired ? h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: "Goal" }), h("strong", { className: "kpi-value", textContent: `${profile.desired} kg` }), h("span", { className: "kpi-sub", textContent: `${Math.abs(latest.kg - profile.desired).toFixed(1)} kg remaining` })) : h("span")
      )
    ));
  }

  if (profile && latest) {
    const r = calculate({ ...profile, weight: latest.kg });
    parts.push(...r.warnings.map((w) => h("p", { role: "alert", className: "warning", textContent: w })));
    if (r.bmr) {
      parts.push(line(`BMI ${r.bmi}`), line(`BMR ${r.bmr} kcal`), line(`Maintenance (TDEE) ${r.tdee} kcal`),
        line(`Suggested: ${r.kcal} kcal, protein ${r.protein} g, carbs ${r.carbs} g, fat ${r.fat} g`),
        button("Use as daily targets", async () => {
          if (!(await confirmAction("Daily targets", "Your current calorie and macro targets will be replaced. You can edit them in Food.", "Use"))) return;
          try {
            const old = (await all("meta")).find((m) => m.id === "nutrition_targets");
            await setTargets(null, { kcal: String(r.kcal), protein: String(r.protein), carbs: String(r.carbs), fat: String(r.fat), fiber: old?.fiber ? String(old.fiber / 100) : "" }, old || { id: "nutrition_targets", updatedAt: "" });
            toast("Targets saved.");
          } catch (e) { toast(e.message, "error"); }
        }),
        h("p", { textContent: `Estimates from Mifflin-St Jeor: 10×${latest.kg} kg + 6.25×${profile.height} cm − 5×${profile.age} ${profile.sex === "male" ? "+ 5" : "− 161"}, times ${profile.activity} for activity. Protein 1.6 g/kg, fat 25% of calories. Not medical advice.` }));
    }
    if (profile.desired) parts.push(line(`${Math.abs(latest.kg - profile.desired).toFixed(1)} kg from your desired ${profile.desired} kg`));
  } else parts.push(h("p", { textContent: "Add your profile and a weight to see estimates." }));

  if (weights.length > 1) parts.push(chart(weights));
  parts.push(h("h2", { className: "section-heading", textContent: "Weight history" }), ...[...weights].reverse().map((w) =>
    line(`${w.date}: ${w.kg} kg${w.waist ? `, waist ${w.waist} cm` : ""}`, h("button", { type: "button", className: "btn", textContent: "Edit", "data-search-edit": `weight:${w.id}`, onclick: () => addWeight(w) }), button("Delete", async () => {
      if (!(await confirmAction("Delete measurement", `Delete the entry from ${w.date}?`, "Delete"))) return;
      try { await remove("meta", w.id, w); emit("health.weight.updated", { id: w.id }); await refresh(); } catch (e) { toast(e.message, "error"); }
    }))));
  return parts;
});
