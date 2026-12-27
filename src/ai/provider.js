import { all, save, remove } from "../health/records.js";

const DEFAULT_TIMEOUT = 20000;
const RETRY_STATUSES = new Set([429, 502, 503, 504]);

export async function loadProviderConfig() {
  const meta = await all("meta");
  const config = meta.find((m) => m.id === "ai:config") || {};
  const secret = meta.find((m) => m.id === "ai:secret") || {};
  const sessionKey = String(sessionStorage.getItem("my-assistant-ai-key") || "").trim();
  const storedKey = String(secret.apiKey || "").trim();
  return {
    endpoint: String(config.endpoint || "").trim(),
    proxyUrl: String(config.proxyUrl || "").trim(),
    model: String(config.model || "").trim(),
    timeoutMs: Number(config.timeoutMs) > 0 ? Number(config.timeoutMs) : DEFAULT_TIMEOUT,
    apiKey: sessionKey || storedKey,
    hasKey: Boolean(sessionKey || storedKey),
    keyStorage: sessionKey ? "session" : storedKey ? "device" : "none"
  };
}

export async function saveProviderConfig({ endpoint, model, apiKey, proxyUrl, timeoutMs, sessionOnly = false }) {
  const current = await loadProviderConfig();
  await save("meta", {
    id: "ai:config",
    endpoint: String(endpoint ?? current.endpoint).trim(),
    proxyUrl: String(proxyUrl ?? current.proxyUrl).trim(),
    model: String(model ?? current.model).trim(),
    timeoutMs: Number(timeoutMs) > 0 ? Number(timeoutMs) : current.timeoutMs,
    updatedAt: new Date().toISOString()
  });
  if (apiKey != null && String(apiKey).trim()) {
    if (sessionOnly) {
      sessionStorage.setItem("my-assistant-ai-key", String(apiKey).trim());
      await remove("meta", "ai:secret");
    } else {
      sessionStorage.removeItem("my-assistant-ai-key");
      await save("meta", { id: "ai:secret", apiKey: String(apiKey).trim(), updatedAt: new Date().toISOString() });
    }
  }
}

export async function clearApiKey() {
  sessionStorage.removeItem("my-assistant-ai-key");
  await remove("meta", "ai:secret");
}

export function providerReady(config) {
  return Boolean((config?.proxyUrl || config?.endpoint) && config?.model);
}

export function connectionMode(config) {
  if (config?.proxyUrl) return "proxy";
  if (config?.endpoint) return "direct";
  return "unavailable";
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function postJson(url, { headers, body, timeoutMs }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { method: "POST", headers, body, signal: controller.signal });
  } catch (error) {
    if (error?.name === "AbortError") {
      const timeout = new Error("The AI provider timed out.");
      timeout.code = "PROVIDER_TIMEOUT";
      throw timeout;
    }
    const offline = new Error("The AI provider could not be reached.");
    offline.code = "PROVIDER_UNREACHABLE";
    throw offline;
  } finally {
    clearTimeout(timer);
  }
}

export async function completeChat({ messages, tools }) {
  const config = await loadProviderConfig();
  if (!providerReady(config)) {
    const error = new Error("AI provider is not configured.");
    error.code = "PROVIDER_UNAVAILABLE";
    throw error;
  }
  const url = config.proxyUrl || config.endpoint;
  const headers = { "Content-Type": "application/json" };
  if (!config.proxyUrl && config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
  const payload = JSON.stringify({ model: config.model, messages, tools, tool_choice: tools?.length ? "auto" : undefined });

  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await postJson(url, { headers, body: payload, timeoutMs: config.timeoutMs });
      if (RETRY_STATUSES.has(response.status) && attempt < 2) {
        await wait(400 * (attempt + 1));
        continue;
      }
      if (response.status === 429) {
        const error = new Error("The AI provider rate-limited this request. Try again shortly.");
        error.code = "PROVIDER_RATE_LIMIT";
        throw error;
      }
      if (!response.ok) throw new Error(`The AI provider returned ${response.status}.`);
      const data = await response.json();
      const choice = data.choices?.[0]?.message;
      if (!choice) throw new Error("The AI provider returned an empty response.");
      return choice;
    } catch (error) {
      lastError = error;
      if (error.code === "PROVIDER_UNAVAILABLE" || attempt === 2) throw error;
      if ((error.code === "PROVIDER_UNREACHABLE" || error.code === "PROVIDER_TIMEOUT") && attempt < 2) {
        await wait(400 * (attempt + 1));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

export async function testConnection() {
  const config = await loadProviderConfig();
  if (!providerReady(config)) {
    return { ok: false, mode: "unavailable", message: "AI provider is not configured." };
  }
  try {
    await completeChat({ messages: [{ role: "user", content: "Reply with the single word ready." }], tools: [] });
    return { ok: true, mode: connectionMode(config), message: "The configured provider answered." };
  } catch (error) {
    return { ok: false, mode: connectionMode(config), message: error.message };
  }
}
