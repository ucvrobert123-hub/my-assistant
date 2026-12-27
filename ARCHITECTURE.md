# Architecture

## Runtime

- Vanilla HTML, CSS, and ES modules
- Hash router in `src/core/router.js`
- IndexedDB client in `src/core/db/client.js`
- Service worker `sw.js`, cache `my-assistant-v5.10`, network-first with cache fallback
- Local static server used for development: `http://127.0.0.1:8765/`

## Shell

`index.html` provides the Paper & Ink shell: sidebar on desktop, bottom navigation on mobile, Search, Quick add, and Notifications. The owner name Robert is shown in the header. `src/ui/shell.js` mounts one global floating Search control for every route. `src/core/owner.js` creates the single Robert profile if it is missing.

Primary routes: dashboard, finance, planning, health.  
Secondary routes: goals, shopping, reminders, review, calendar, journal, settings.

## Data

Database name: `my-assistant-db`  
Current version: `3`  
All stores use `keyPath: "id"`.

Version 3 only creates missing stores. It does not delete existing records. V5.3 did not bump the schema. New financial writes use EUR. Historical RON records, if present, stay stored with their original currency.

On startup, V5.3 removes obsolete `ai:config` and `ai:secret` meta records and the session API key. Historical `conversations` rows, if present, stay in IndexedDB and in backups. The unused store is kept so existing databases and restore files still open.

## Search

`src/commands/registry.js` searches commands and stored records. `src/search/records.js` opens the matching edit screen. The floating Search control uses one idle / armed / open state machine: first tap activates, second tap opens Search.

## Cross-module flow

`src/core/events.js` is an in-memory event bus with duplicate-id protection and a depth guard.

- Reminders, tasks, shopping lists, and notifications emit after writes
- Finance service emits after successful post, reverse, debt, transfer, savings, budget, checkout, and distribute writes
- Dashboard listens for non-notification events and reloads its cards
- The shell refreshes the notification badge from events
- Rules evaluate reminder, budget, goal, task, and Sunday review conditions

## Planning

`src/planning/daily.js` builds a deterministic daily plan from open reminders, tasks, and goal deadlines.

## Backup

`src/core/backup/backup.js` exports format 1 and records `backup:last` in `meta`. Restore validates first, then replaces stores in one transaction. A failed restore aborts and leaves the previous records. Dashboard and Settings show the last recorded export.

## PWA

Manifest, icons, and the service worker are present. Offline use depends on the cached shell. This is a browser PWA, not a native Android package.
