# AI System Design

## Status

The assistant architecture is implemented. A real model is **not** connected until the user saves an endpoint and model in Settings.

Without that configuration:

- The assistant panel states that the provider is unavailable.
- The panel does not invent answers.
- Search and local commands still work.

## Provider

`src/ai/provider.js` posts an OpenAI-compatible chat payload to the configured endpoint. The optional API key is stored in IndexedDB on this device. It is not hardcoded and is not committed. Saving Settings with an empty key field keeps the previously stored key.

A browser-only PWA cannot keep a key secret from the device owner. Most public model APIs also block direct browser calls. A future server proxy would be required for those providers.

## Context

`src/ai/context.js` sends a small summary: date, time, current screen, balances, debts, savings, latest weight, today's calories, active goals, open reminders, and open tasks. It does not send the full database.

## Tools

`src/ai/tools.js` registers named tools with permission levels:

- `read`: balances, debts, savings, summary, weight, nutrition, goals, reminders, timeline, navigation
- `low`: weight, meal, reminder create/complete/update, tasks, shopping list/item
- `sensitive`: expense, income, debt repayment, reminder delete

Sensitive tools require confirmation. Duplicate non-read executions are rejected for the same proposal key.

## What is not claimed

- No model is connected by default.
- Tool calls from a model are executed only after local validation.
- Arbitrary model-generated JavaScript is never executed.
- A real provider still needs a reachable endpoint. Many public APIs also need a server proxy because of CORS.
