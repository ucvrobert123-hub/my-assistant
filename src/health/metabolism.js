export const ACTIVITY = [["1.2", "Sedentary"], ["1.375", "Light (1–3 days a week)"], ["1.55", "Moderate (3–5 days)"], ["1.725", "High (6–7 days)"], ["1.9", "Very high"]];

// Mifflin-St Jeor. Estimates for adults, not medical advice.
export function calculate({ age, height, weight, sex, activity, goal, pace }) {
  const bmi = weight / (height / 100) ** 2;
  if (age < 18) return { bmi: null, warnings: ["These formulas are for adults. Under 18, ask a doctor instead of using calorie targets."] };
  const bmr = 10 * weight + 6.25 * height - 5 * age + (sex === "male" ? 5 : -161);
  const tdee = bmr * Number(activity);
  const warnings = [];
  const floor = Math.max(bmr, sex === "male" ? 1500 : 1200);
  const direction = goal === "lose" ? -1 : goal === "gain" ? 1 : 0;
  let target = tdee + direction * pace * 1100; // about 7700 kcal per kg, spread over 7 days
  if (goal === "lose" && bmi < 18.5) { target = tdee; warnings.push("BMI is already below 18.5, so no deficit is suggested. Talk to a doctor."); }
  else if (goal === "lose" && target < floor) { target = floor; warnings.push("That pace needs too few calories. The suggestion is limited to a safer minimum."); }
  if (direction && pace > weight * 0.01) warnings.push("Changing more than about 1% of body weight a week is aggressive.");
  const protein = 1.6 * weight, fat = (target * 0.25) / 9;
  const carbs = Math.max(0, (target - protein * 4 - fat * 9) / 4);
  const round = Math.round;
  return { bmi: round(bmi * 10) / 10, bmr: round(bmr), tdee: round(tdee), kcal: round(target), protein: round(protein), fat: round(fat), carbs: round(carbs), warnings };
}
