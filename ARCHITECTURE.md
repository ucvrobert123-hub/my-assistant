# Architecture

## Runtime

- Vanilla HTML, CSS, and ES modules
- Hash router in `src/core/router.js`
- IndexedDB client in `src/core/db/client.js`
- Service worker `sw.js`, cache `my-assistant-v5.2`, network-first with cache fallback
- Local static server used for development: `http://127.0.0.1:8765/`

## Shell

`index.html` provides the Obsidian shell: sidebar on desktop, bottom navigation on mobile, Search, Quick add, Notifications, and a floating assistant button mounted by `src/ui/shell.js`.

Primary routes: dashboard, finance, health.  
Secondary routes: goals, shopping, reminders, planning, review, calendar, journal, settings.

## Data

Database name: `my-assistant-db`  
Current version: `3`  
All stores use `keyPath: "id"`.

Version 3 only creates missing stores. It does not delete existing records. V5.2 did not bump the schema. New settings live in `meta`. New financial writes use EUR. Historical RON records, if present, stay stored with their original currency.

## Cross-module flow

`src/core/events.js` is an in-memory event bus with duplicate-id protection and a depth guard.

- Reminders, tasks, shopping lists, and notifications emit after writes
- Finance service emits after successful post, reverse, debt, transfer, savings, budget, checkout, and distribute writes
- Dashboard listens for non-notification events and reloads its cards
- The shell refreshes the notification badge from events
- Rules evaluate reminder, budget, goal, task, and Sunday review conditions

## Planning

`src/planning/daily.js` builds a deterministic daily plan from open reminders, tasks, and goal deadlines. Planning and Dashboard use that plan when AI is unavailable.

## Assistant

- Provider config: `src/ai/provider.js`
- Base context: `src/ai/context.js`
- Query retrieval: `src/ai/retrieval.js`
- Tools: `src/ai/tools.js`
- UI: `src/ui/assistant.js`
- Optional local proxy: `tools/ai-proxy.ps1`

The assistant never receives unrestricted IndexedDB access. Tools call existing application services. Required tool arguments are validated. Non-read actions ask for confirmation in the assistant UI. Sensitive tools also refuse execution without confirmation. If no endpoint or proxy is configured, the UI shows an unavailable state.

## Backup

`src/core/backup/backup.js` exports format 1. Restore validates first, then replaces stores in one transaction. A failed restore aborts and leaves the previous records.

## PWA

Manifest, icons, and the service worker are present. Offline use depends on the cached shell. This is a browser PWA, not a native Android package.
