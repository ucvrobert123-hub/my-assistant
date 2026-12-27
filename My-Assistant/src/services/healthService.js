import { healthRepo } from "../state/store.js";

export async function addHealthLog({ note, metric }) {
  const cleanNote = String(note || "").trim();
  if (!cleanNote) return null;
  return healthRepo.add({ note: cleanNote, metric: String(metric || "").trim() });
}

export async function getHealthLogs() {
  return healthRepo.list();
}
