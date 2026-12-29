import { all, save, remove } from "./records.js";
import { emit } from "../core/events.js";

/* Body measurements are extra `meta` rows. Weight stays in the existing `weight:` records. */

const now = () => new Date().toISOString();

export const listMeasures = async () => (await all("meta")).filter((row) => row.id.startsWith("measure:")).sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));

export async function saveMeasure(id, input, loaded) {
  const name = String(input.name || "").trim();
  if (!name) throw new Error("Enter a measurement name, such as Waist.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date || "")) throw new Error("Choose a date.");
  const value = Number(String(input.value ?? "").trim().replace(",", "."));
  if (!Number.isFinite(value) || value <= 0) throw new Error("Enter a measurement greater than zero.");
  const unit = String(input.unit || "cm").trim() || "cm";
  const record = {
    id: id || `measure:${crypto.randomUUID()}`,
    name, date: input.date, value: Math.round(value * 10) / 10, unit,
    note: String(input.note || "").trim(),
    createdAt: (loaded && loaded.createdAt) || input.createdAt || now(),
    updatedAt: now()
  };
  if (id && (loaded !== undefined || input.updatedAt !== undefined)) await save("meta", record, loaded ?? input);
  else await save("meta", record);
  emit("measure.updated", { id: record.id });
  return record;
}

export async function deleteMeasure(id, loaded) {
  await remove("meta", id, loaded);
  emit("measure.updated", { id });
}
