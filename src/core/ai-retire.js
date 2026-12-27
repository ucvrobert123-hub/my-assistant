import { all, remove } from "../health/records.js";

const AI_META_IDS = ["ai:config", "ai:secret"];

export async function retireObsoleteAiData() {
  try { sessionStorage.removeItem("my-assistant-ai-key"); } catch {}
  const meta = await all("meta");
  for (const id of AI_META_IDS) {
    if (meta.some((row) => row.id === id)) await remove("meta", id);
  }
}
