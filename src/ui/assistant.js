import { h } from "./views/shared.js";
import { openOverlay, confirmAction, toast } from "./components/overlay.js";
import { loadProviderConfig, providerReady, completeChat, connectionMode } from "../ai/provider.js";
import { retrieveContext, retrievalPrompt } from "../ai/retrieval.js";
import { executeTool, toolSchemas, getTool } from "../ai/tools.js";
import { all, save, remove } from "../health/records.js";

const SUGGESTIONS = ["Show my expenses this month.", "How much debt do I have?", "How close am I to my savings goal?", "Prepare a weekly review.", "What should I prioritize next week?"];

async function loadHistory() {
  return (await all("conversations")).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

async function appendMessage(role, content, extra = {}) {
  const record = { id: crypto.randomUUID(), role, content, createdAt: new Date().toISOString(), ...extra };
  await save("conversations", record);
  return record;
}

export async function openAssistant({ route } = {}) {
  const config = await loadProviderConfig();
  const ready = providerReady(config);
  const log = h("div", { className: "assistant-log stack", ariaLive: "polite" });
  const status = h("p", { className: "kpi-sub", role: "status" });
  const input = h("textarea", { className: "field assistant-composer", ariaLabel: "Message the assistant", placeholder: ready ? "Ask about your recorded data…" : "AI provider is not configured." });
  const send = h("button", { type: "button", className: "btn btn--primary", textContent: "Send" });
  const retry = h("button", { type: "button", className: "btn", textContent: "Retry", hidden: true });
  let lastPrompt = "";

  const draw = async () => {
    const history = await loadHistory();
    log.replaceChildren(...(history.length ? history.map((m) => h("div", { className: `assistant-msg assistant-msg--${m.role}` },
      h("span", { className: "kpi-sub", textContent: m.role === "user" ? "You" : "Assistant" }),
      h("p", { textContent: m.content })
    )) : [h("p", { className: "empty-state", textContent: ready ? "Ask a question about your stored records." : "No model endpoint is configured. Local commands still work from Search." })]));
    log.scrollTop = log.scrollHeight;
  };

  const runProposal = async (toolId, args, proposalId) => {
    const tool = getTool(toolId) || getTool(toolId.replaceAll("_", "."));
    if (!tool) throw new Error("The assistant proposed an unknown action.");
    if (tool.permission !== "read") {
      const ok = await confirmAction("Confirm action", `${tool.description}\n${JSON.stringify(args)}`, "Confirm");
      if (!ok) throw new Error("Action cancelled.");
    }
    const executed = await executeTool(tool.id, args, { confirmed: true, proposalId });
    const detail = executed.result == null ? "" : `\n${typeof executed.result === "string" ? executed.result : JSON.stringify(executed.result)}`;
    await appendMessage("assistant", `Done: ${tool.description}${detail}`);
    return executed;
  };

  const submit = async (text) => {
    const prompt = String(text || "").trim();
    if (!prompt) return;
    lastPrompt = prompt;
    retry.hidden = true;
    send.disabled = true;
    status.textContent = "Sending…";
    const historyBefore = await loadHistory();
    const last = historyBefore.at(-1);
    if (!(last?.role === "user" && last.content === prompt)) await appendMessage("user", prompt);
    input.value = "";
    await draw();
    try {
      if (!ready) throw Object.assign(new Error("AI provider is not configured. Open Settings to add an endpoint, or use Search for local commands."), { code: "PROVIDER_UNAVAILABLE" });
      const ctx = await retrieveContext({ route, query: prompt });
      const history = await loadHistory();
      const choice = await completeChat({
        messages: [
          { role: "system", content: `You are My Assistant. Connection mode: ${connectionMode(config)}. ${retrievalPrompt(ctx)}` },
          ...history.slice(-12).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }))
        ],
        tools: toolSchemas()
      });
      if (choice.tool_calls?.length) {
        for (const call of choice.tool_calls) {
          let args = {};
          try {
            args = typeof call.function?.arguments === "string" ? JSON.parse(call.function.arguments || "{}") : (call.function?.arguments || {});
          } catch {
            throw new Error("The assistant proposed an action with invalid arguments.");
          }
          await runProposal(call.function.name, args, call.id);
        }
      } else {
        await appendMessage("assistant", choice.content || "No reply.");
      }
      status.textContent = "";
    } catch (e) {
      status.textContent = e.message;
      retry.hidden = false;
    } finally {
      send.disabled = false;
      await draw();
    }
  };

  send.onclick = () => submit(input.value);
  retry.onclick = () => submit(lastPrompt);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(input.value); } });

  const chips = h("div", { className: "row" }, ...SUGGESTIONS.map((text) => h("button", { type: "button", className: "btn", textContent: text, onclick: () => submit(text) })));
  const privacy = h("div", { className: "row" },
    h("button", { type: "button", className: "btn", textContent: "Clear conversation", onclick: async () => {
      if (!(await confirmAction("Clear conversation", "This removes assistant messages stored on this device.", "Clear"))) return;
      for (const m of await loadHistory()) await remove("conversations", m.id);
      await draw();
      toast("Conversation cleared.");
    } }),
    h("a", { className: "ghost-link", href: "#/settings", textContent: "Privacy and provider settings" })
  );

  await draw();
  openOverlay(ready ? "Assistant" : "Assistant unavailable", h("div", { className: "stack assistant-panel" },
    h("p", { className: "kpi-sub", textContent: ready ? `Connected mode: ${connectionMode(config)}. Replies use the configured provider and only the relevant local context.` : "A real model is not connected. This panel will not invent answers." }),
    log, chips, input, h("div", { className: "row" }, send, retry), status, privacy
  ), undefined, { kind: "assistant" });
}
