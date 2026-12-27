import { h } from "./shared.js";
import { button, line, section } from "./kit.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction, toast } from "../components/overlay.js";
import { all, save, remove } from "../../health/records.js";
import { setTargets } from "../../health/nutrition.js";
import { ACTIVITY, calculate } from "../../health/metabolism.js";

const number = (text, min, max, label) => {
  const v = Number(String(text ?? "").trim().replace(",", "."));
  if (!String(text ?? "").trim() || !(v >= min && v <= max)) throw new Error(`${label} must be between ${min} and ${max}.`);
  return v;
};

async function saveProfile(_, d) {
  await save("meta", {
    id: "profile",
    age: number(d.age, 13, 120, "Age"),
    height: number(d.height, 100, 250, "Height in cm"),
    sex: d.sex,
    activity: d.activity,
    goal: d.goal,
    pace: d.goal === "maintain" ? 0 : number(d.pace, 0.05, 2, "Weekly pace in kg"),
    desired: String(d.desired ?? "").trim() ? number(d.desired, 30, 300, "Desired weight") : null
  });
}

async function saveWeight(_, d) {
  const date = String(d?.date || "").trim() || new Date().toLocaleDateString("en-CA");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > new Date().toLocaleDateString("en-CA")) {
    throw new Error("Choose today or an earlier date.");
  }
  const record = {
    id: `weight:${date}`,
    date,
    kg: number(d.kg, 30, 300, "Weight in kg"),
    waist: String(d.waist ?? "").trim() ? number(d.waist, 40, 250, "Waist in cm") : null
  };
  await save("meta", record);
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
    formSheet("Health profile", fields, saveProfile, refresh);
  };
  const addWeight = () => {
    const date = h("input", { type: "date", name: "date", className: "field", ariaLabel: "Date", value: new Date().toLocaleDateString("en-CA") });
    formSheet("Record weight", [date, input("kg", "Weight (kg)", "decimal"), input("waist", "Waist (cm), optional", "decimal")], saveWeight, refresh);
  };
  const parts = [button(profile ? "Edit profile" : "Set up profile", editProfile), button("Record weight", addWeight)];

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
            await setTargets(null, { kcal: String(r.kcal), protein: String(r.protein), carbs: String(r.carbs), fat: String(r.fat), fiber: old?.fiber ? String(old.fiber / 100) : "" });
            toast("Targets saved.");
          } catch (e) { toast(e.message, "error"); }
        }),
        h("p", { textContent: `Estimates from Mifflin-St Jeor: 10×${latest.kg} kg + 6.25×${profile.height} cm − 5×${profile.age} ${profile.sex === "male" ? "+ 5" : "− 161"}, times ${profile.activity} for activity. Protein 1.6 g/kg, fat 25% of calories. Not medical advice.` }));
    }
    if (profile.desired) parts.push(line(`${Math.abs(latest.kg - profile.desired).toFixed(1)} kg from your desired ${profile.desired} kg`));
  } else parts.push(h("p", { textContent: "Add your profile and a weight to see estimates." }));

  if (weights.length > 1) parts.push(chart(weights));
  parts.push(h("h2", { className: "section-heading", textContent: "Weight history" }), ...[...weights].reverse().slice(0, 14).map((w) =>
    line(`${w.date}: ${w.kg} kg${w.waist ? `, waist ${w.waist} cm` : ""}`, button("Delete", async () => {
      if (!(await confirmAction("Delete measurement", `Delete the entry from ${w.date}?`, "Delete"))) return;
      try { await remove("meta", w.id); await refresh(); } catch (e) { toast(e.message, "error"); }
    }))));
  return parts;
});
