import { run } from "../core/db/client.js";
import { putRecord } from "../core/db/record.js";
import { parseAmount } from "../finance/money.js";
import { emit } from "../core/events.js";

export const NUTRIENTS = [["kcal", "Calories", "kcal"], ["protein", "Protein", "g"], ["carbs", "Carbohydrates", "g"], ["fat", "Fat", "g"], ["fiber", "Fiber", "g"]];
const optional = (text) => (String(text ?? "").trim() ? parseAmount(text) : null);

export const loadFood = () => run(["foods", "meal_logs", "meta"], "readonly", (tx, done) => {
  const data = {};
  let left = 3;
  for (const n of ["foods", "meal_logs", "meta"]) {
    tx.objectStore(n).getAll().onsuccess = (e) => {
      data[n] = e.target.result;
      if (--left === 0) done(data);
    };
  }
});

const put = (store, record) => run([store], "readwrite", (tx) => { putRecord(tx.objectStore(store), record); });
const values = (input) => Object.fromEntries(NUTRIENTS.map(([k]) => [k, optional(input[k])]));

export async function addFood(id, input) {
  if (!input.name.trim()) throw new Error("Enter a food name.");
  await put("foods", { id, name: input.name.trim(), estimate: input.estimate === "yes", per100: values(input), createdAt: new Date().toISOString() });
  emit("health.food.updated", { id });
}

export async function logMeal(id, { foodId, meal, grams, date }) {
  const quantity = parseAmount(grams);
  if (!quantity || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Enter a date and a quantity above zero.");
  const { foods } = await loadFood();
  const food = foods.find((f) => f.id === foodId);
  if (!food) throw new Error("Food not found.");
  await put("meal_logs", { id, date, meal, quantity, name: food.name, estimate: food.estimate, per100: food.per100 });
  emit("health.meal.updated", { id });
}

export const removeMeal = async (id) => {
  await run(["meal_logs"], "readwrite", (tx) => { tx.objectStore("meal_logs").delete(id); });
  emit("health.meal.updated", { id });
};
export const setTargets = async (_, input) => {
  await put("meta", { id: "nutrition_targets", ...values(input) });
  emit("health.profile.updated", { id: "nutrition_targets" });
};

export function totals(logs) {
  return Object.fromEntries(NUTRIENTS.map(([key]) => {
    let sum = 0n, unknown = 0;
    for (const log of logs) {
      if (log.per100[key] == null) unknown++;
      else sum += (BigInt(log.per100[key]) * BigInt(log.quantity) + 5000n) / 10000n;
    }
    return [key, { value: Number(sum), unknown }];
  }));
}

export async function saveFood(food) {
  await put("foods", food);
  emit("health.food.updated", { id: food.id });
}
export async function editFood(food, input) {
  if (!input.name.trim()) throw new Error("Enter a food name.");
  await put("foods", { ...food, name: input.name.trim(), estimate: input.estimate === "yes", per100: values(input) });
  emit("health.food.updated", { id: food.id });
}
export async function editMeal(log, { grams, meal }) {
  const quantity = parseAmount(grams);
  if (!quantity) throw new Error("Enter a quantity above zero.");
  await put("meal_logs", { ...log, quantity, meal });
  emit("health.meal.updated", { id: log.id });
}

export async function copyMeal(log, targetDate, targetMeal = log.meal) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) throw new Error("Choose a valid date.");
  const record = {
    id: crypto.randomUUID(),
    date: targetDate,
    meal: targetMeal,
    quantity: log.quantity,
    name: log.name,
    estimate: log.estimate,
    per100: { ...log.per100 }
  };
  await put("meal_logs", record);
  emit("health.meal.updated", { id: record.id });
}
