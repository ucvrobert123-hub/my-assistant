# Architecture

## Runtime

- Vanilla HTML, CSS, and ES modules
- Hash router in `src/core/router.js`
- IndexedDB client in `src/core/db/client.js`
- Service worker `sw.js`, cache `my-assistant-v5.0.1`, network-first with cache fallback
- Local static server used for development: `http://127.0.0.1:8765/`

## Shell

`index.html` provides the Obsidian shell: sidebar on desktop, bottom navigation on mobile, Search, Quick add, Notifications, and a floating assistant button mounted by `src/ui/shell.js`.

Primary routes: dashboard, finance, health.  
Secondary routes: goals, shopping, reminders, planning, review, calendar, journal, settings.

## Data

Database name: `my-assistant-db`  
Current version: `3`  
All stores use `keyPath: "id"`.

Version 3 only creates missing stores. It does not delete existing records.

## Cross-module flow

`src/core/events.js` is an in-memory event bus. Domain modules emit events after successful writes. The shell refreshes the notification badge from those events. Views still reload their own data after local saves.

## Assistant

- Provider config: `src/ai/provider.js`
- Context: `src/ai/context.js`
- Tools: `src/ai/tools.js`
- UI: `src/ui/assistant.js`

The assistant never receives unrestricted IndexedDB access. Tools call existing application services. Sensitive tools require confirmation. If no endpoint is configured, the UI shows an unavailable state.

## Backup

`src/core/backup/validation.js` accepts legacy `dbVersion: 1` backups and current `dbVersion: 3` backups. Restore still requires a safety export and explicit confirmation. A failed restore aborts the IndexedDB transaction, so a rejected import does not leave a partial write.
