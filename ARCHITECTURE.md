# Architecture

## Runtime

- Vanilla HTML, CSS, and ES modules
- Hash router in `src/core/router.js`
- IndexedDB client in `src/core/db/client.js`
- Service worker `sw.js`, cache `my-assistant-v6.0`, network-first with cache fallback
- Local static server used for development: `http://127.0.0.1:8765/`

## Shell

`index.html` provides the Paper & Ink shell: sidebar on desktop, bottom navigation on mobile, Search, Quick add, and Notifications. The owner name Robert is shown in the header. `src/ui/shell.js` mounts one global floating Search control for every route. `src/core/owner.js` creates the single Robert profile if it is missing.

Primary routes: dashboard, finance, planning, health.  
Personal progress routes (v6.0): progress, habits, milestones, reality.  
Secondary routes: goals, shopping, reminders, review, calendar, journal (Life Timeline), settings.

## Data

Database name: `my-assistant-db`  
Current version: `4`  
All stores use `keyPath: "id"`.

Version 4 adds the Personal OS stores `journal_entries`, `habits`, `habit_completions`, and `milestones` with indexes. It only creates; a failed upgrade rolls back to version 3 unchanged. `useDatabase(name)` points the client at another database; tests use it so they never open the owner's database. See `PERSONAL_OS.md`.

Version 3 only creates missing stores. It does not delete existing records. V5.3 did not bump the schema. New financial writes use EUR. Historical RON records, if present, stay stored with their original currency.

On startup, V5.3 removes obsolete `ai:config` and `ai:secret` meta records and the session API key. Historical `conversations` rows, if present, stay in IndexedDB and in backups. The unused store is kept so existing databases and restore files still open.

## Search

`src/commands/registry.js` searches commands and stored records, including journal entries, habits, habit notes, and milestones. `src/search/records.js` opens the matching edit screen or detail sheet. The floating Search control uses one idle / armed / open state machine: first tap activates, second tap opens Search.

## Cross-module flow

`src/core/events.js` is an in-memory event bus with duplicate-id protection and a depth guard.

- Reminders, tasks, shopping lists, and notifications emit after writes
- Finance service emits after successful post, reverse, debt, transfer, savings, budget, checkout, and distribute writes
- Dashboard listens for non-notification events and reloads its cards
- The shell refreshes the notification badge from events
- Rules evaluate reminder, budget, goal, task, habit reminder, and Sunday review conditions
- Personal OS writes emit `progress.journal.updated`, `progress.habit.updated`, `progress.habit.completed`, and `progress.milestone.updated`; Dashboard and the modules refresh from them

## Personal OS

`src/progress/` holds data and statistics with no DOM access: dates, journal, habits, consistency, milestones, reality, snapshot. `src/ui/views/` holds one screen per module, sharing form and chart parts from `src/ui/progress/parts.js`. Details are in `PERSONAL_OS.md`.

## Planning

`src/planning/daily.js` builds a deterministic daily plan from open reminders, tasks, and goal deadlines.

## Backup

`src/core/backup/backup.js` exports format 1 (`dbVersion: 4`, including the Personal OS stores) inside the password-protected format 2 wrapper and records `backup:last` in `meta`. Version 1 and 3 backups still verify; their missing stores restore as empty. Restore validates first, then replaces stores in one transaction. A failed restore aborts and leaves the previous records. Dashboard and Settings show the last recorded export.

## PWA

Manifest, icons, and the service worker are present. Offline use depends on the cached shell. This is a browser PWA, not a native Android package.
