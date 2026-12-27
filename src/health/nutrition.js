import { run } from "../core/db/client.js";
import { parseAmount } from "../finance/money.js";

export const NUTRIENTS = [["kcal", "Calories", "kcal"], ["protein", "Protein", "g"], ["carbs", "Carbohydrates", "g"], ["fat", "Fat", "g"], ["fiber", "Fiber", "g"]];
const optional = (text) => (String(text).trim() ? parseAmount(text) : null); // null = unknown, not zero

export const loadFood = () => run(["foods", "meal_logs", "meta"], "readonly", (tx, done) => {
  const data = {};
  for (const n of ["foods", "meal_logs", "meta"]) tx.objectStore(n).getAll().onsuccess = (e) => { data[n] = e.target.result; done(data); };
});

const put = (store, record) => run([store], "readwrite", (tx) => { tx.objectStore(store).put(record); });
const values = (input) => Object.fromEntries(NUTRIENTS.map(([k]) => [k, optional(input[k])]));

export async function addFood(id, input) {
  if (!input.name.trim()) throw new Error("Enter a food name.");
  await put("foods", { id, name: input.name.trim(), estimate: input.estimate === "yes", per100: values(input), createdAt: new Date().toISOString() });
}

// The log keeps its own copy, so editing or removing a food never rewrites history.
export async function logMeal(id, { foodId, meal, grams, date }) {
  const quantity = parseAmount(grams);
  if (!quantity || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Enter a date and a quantity above zero.");
  const { foods } = await loadFood();
  const food = foods.find((f) => f.id === foodId);
  if (!food) throw new Error("Food not found.");
  await put("meal_logs", { id, date, meal, quantity, name: food.name, estimate: food.estimate, per100: food.per100 });
}

export const removeMeal = (id) => run(["meal_logs"], "readwrite", (tx) => { tx.objectStore("meal_logs").delete(id); });
export const setTargets = async (_, input) => put("meta", { id: "nutrition_targets", ...values(input) });

// Values are stored in hundredths; the result is too.
export function totals(logs) {
  return Object.fromEntries(NUTRIENTS.map(([key]) => {
    let sum = 0n, unknown = 0;
    for (const log of logs) {
      if (log.per100[key] == null) unknown++; // also older records without fiber
      else sum += (BigInt(log.per100[key]) * BigInt(log.quantity) + 5000n) / 10000n;
    }
    return [key, { value: Number(sum), unknown }];
  }));
}

export const saveFood = (food) => put("foods", food);
export async function editFood(food, input) {
  if (!input.name.trim()) throw new Error("Enter a food name.");
  await put("foods", { ...food, name: input.name.trim(), estimate: input.estimate === "yes", per100: values(input) });
}
export async function editMeal(log, { grams, meal }) {
  const quantity = parseAmount(grams);
  if (!quantity) throw new Error("Enter a quantity above zero.");
  await put("meal_logs", { ...log, quantity, meal });
}
