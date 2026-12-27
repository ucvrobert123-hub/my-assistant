import { all, save } from "../health/records.js";

export async function loadProviderConfig() {
  const meta = await all("meta");
  const config = meta.find((m) => m.id === "ai:config") || {};
  const secret = meta.find((m) => m.id === "ai:secret") || {};
  return {
    endpoint: String(config.endpoint || "").trim(),
    model: String(config.model || "").trim(),
    apiKey: String(secret.apiKey || "").trim()
  };
}

export async function saveProviderConfig({ endpoint, model, apiKey }) {
  await save("meta", { id: "ai:config", endpoint: String(endpoint || "").trim(), model: String(model || "").trim(), updatedAt: new Date().toISOString() });
  if (apiKey != null && String(apiKey).trim()) await save("meta", { id: "ai:secret", apiKey: String(apiKey).trim(), updatedAt: new Date().toISOString() });
}

export function providerReady(config) {
  return Boolean(config?.endpoint && config?.model);
}

export async function completeChat({ messages, tools }) {
  const config = await loadProviderConfig();
  if (!providerReady(config)) {
    const error = new Error("AI provider is not configured.");
    error.code = "PROVIDER_UNAVAILABLE";
    throw error;
  }
  const headers = { "Content-Type": "application/json" };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
  const response = await fetch(config.endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({ model: config.model, messages, tools, tool_choice: tools?.length ? "auto" : undefined })
  });
  if (!response.ok) throw new Error(`The AI provider returned ${response.status}.`);
  const data = await response.json();
  const choice = data.choices?.[0]?.message;
  if (!choice) throw new Error("The AI provider returned an empty response.");
  return choice;
}
