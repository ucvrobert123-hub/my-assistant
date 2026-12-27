# AI System Design

## Status

The assistant architecture is implemented. A real model is **not** connected until the user saves a model name and either a direct endpoint or a local proxy URL in Settings.

Without that configuration:

- The assistant panel title is `Assistant unavailable`.
- The panel states that a real model is not connected and will not invent answers.
- Sending a prompt stores the user message and returns the unavailable error.
- Search and local commands still work.

No live provider call was executed in V5.1 validation because no endpoint or key was supplied.

## Provider

`src/ai/provider.js`:

- Loads endpoint, optional proxy URL, model, timeout, and optional key from IndexedDB `meta`
- Treats the provider as ready only when a model and either a proxy URL or endpoint exist
- Sends the API key only in direct mode
- Uses `AbortController` for timeouts, default 20 seconds
- Retries unreachable, timeout, 429, 502, 503, and 504 up to three attempts
- Surfaces rate-limit, timeout, unreachable, and HTTP errors
- `testConnection()` reports whether the configured provider actually answered
- Empty Settings key saves keep the stored key
- Clear saved key removes `ai:secret`

A browser-only PWA cannot keep a key secret from the device owner.

## Optional local proxy

`tools/ai-proxy.ps1` listens on `http://127.0.0.1:8787/v1/chat`.

Required environment:

- `MY_ASSISTANT_AI_ENDPOINT`
- `MY_ASSISTANT_AI_KEY` if the provider needs a bearer token

Then set Settings proxy URL to `http://127.0.0.1:8787/v1/chat`. The proxy allows origins `http://127.0.0.1:8765` and `http://localhost:8765`. The proxy was not started during validation because no provider credentials were supplied.

## Context

`src/ai/context.js` sends a small summary: date, time, current screen, balances, debts, savings, latest weight, today's calories, active goals, open reminders, and open tasks.

`src/ai/retrieval.js` adds query matches from reminders, tasks, goals, journal, shopping, timeline, accounts, debts, savings, and budgets. Finance and planning queries also add month totals or the daily plan. The full database is not dumped into every request.

## Tools

`src/ai/tools.js` registers named tools with permission levels:

- `read`: balances, debts, savings, budgets, summary, weight, nutrition, goals, reminders, timeline, daily plan, weekly review, navigation
- `low`: weight, meal, reminder create/complete/update, tasks, shopping list/item, goal update
- `sensitive`: expense, income, debt repayment, reminder delete

Required schema fields are validated. The assistant UI asks for confirmation before any non-read tool. Sensitive tools also refuse execution unless `confirmed` is true. Duplicate non-read executions are rejected for the same proposal key.

## What is not claimed

- No model is connected by default.
- Tool calls from a model are executed only after local validation.
- Arbitrary model-generated JavaScript is never executed.
- A real provider still needs a reachable endpoint. Many public APIs also need the local proxy or another server proxy because of CORS.
