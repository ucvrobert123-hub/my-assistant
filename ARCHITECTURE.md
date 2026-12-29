# Architecture

## Runtime

- Vanilla HTML, CSS, and ES modules
- Hash router in `src/core/router.js`
- IndexedDB client in `src/core/db/client.js`
- Service worker `sw.js`, cache `my-assistant-v7.1`, network-first with cache fallback; the install list holds every module, stylesheet and icon, so the app opens offline after one visit
- App and data-format versions in `src/core/version.js` (`APP_VERSION = "7.1"`, `DATA_VERSION = 1`). IndexedDB stays at version 4
- Local static server used for development: `http://127.0.0.1:8765/`

## Shell

`index.html` and `src/ui/shell.js` provide the Paper & Ink second-edition shell (v7.0). Phones get a top bar and a five-item bottom bar (Today, Money, Plan, Health, More). Wider screens get a grouped sidebar with Search, Quick add, the four main areas, Progress, Reflect and Lists groups, Notifications, Settings and the theme toggle. The owner name Robert is shown in the header. One global floating Search control stays on every route. `src/core/owner.js` creates the single Robert profile if it is missing. `src/ui/shortcuts.js` adds keyboard shortcuts. The shell marks the current area with `data-space`, which picks its hue.

Primary routes: dashboard (Today), finance (Money), planning (Plan), health, more.  
Personal progress routes (v6.0): progress, habits, milestones, reality.  
Secondary routes: goals, shopping, reminders, review, calendar, journal (Life Timeline), settings.

## Data

Database name: `my-assistant-db`  
Current version: `4`  
All stores use `keyPath: "id"`.

Version 4 adds the Personal OS stores `journal_entries`, `habits`, `habit_completions`, and `milestones` with indexes. It only creates; a failed upgrade rolls back to version 3 unchanged. `useDatabase(name)` points the client at another database; tests use it so they never open the owner's database. See `PERSONAL_OS.md`.

### Newer database guard (v6.1)

Before the router starts, `src/main.js` calls `probeDatabase()`. If the stored database version is higher than `4`, or `meta["app:schema"].dataVersion` is higher than `DATA_VERSION`, the client raises `DatabaseTooNewError` and `src/ui/compatibility.js` replaces the app with "Your records belong to a newer version". Nothing is opened for writing, upgraded, deleted, or rewritten. The stored version is read with a version-less open that aborts any upgrade it would start. The guard also covers a newer version opened later in another tab: the open connection closes on `versionchange`, and the block screen appears at the next read or write.

V5.10 and older do not have this guard. Opening a version 4 database in V5.10 shows "Storage error: The requested version (3) is less than the existing version (4)." V5.10 then stops without changing the database; this was checked with the real V5.10 code in a browser.

If another tab holds the older database open, the browser reports the open as "blocked". The client waits 5 seconds for that tab to close its connection before showing "Another My Assistant tab is still using the older database".

Version 3 only creates missing stores. It does not delete existing records. V5.3 did not bump the schema. New financial writes use EUR. Historical RON records, if present, stay stored with their original currency.

On startup, V5.3 removes obsolete `ai:config` and `ai:secret` meta records and the session API key. Historical `conversations` rows, if present, stay in IndexedDB and in backups. The unused store is kept so existing databases and restore files still open.

## Search

`src/commands/registry.js` searches commands and stored records, including journal entries, habits, habit notes, and milestones. `src/search/records.js` opens the matching edit screen or detail sheet. The floating Search control uses one idle / armed / open state machine: first tap activates, second tap opens Search.

Since v6.1, Search ignores case and Romanian diacritics (`foldText` in `src/progress/store.js`) and matches every typed word in any order (`matchesWords`). The Search panel waits for typing to pause, ignores results from an older query, and reads the stored records once per open panel. Journal filters, the Finance transaction search, and the Life Timeline search use the same matching.

## Cross-module flow

`src/core/events.js` is an in-memory event bus with duplicate-id protection and a depth guard. Since v6.1, data events are also sent to other open tabs on the `my-assistant-data` BroadcastChannel, so their screens refresh; notification events are not. `src/core/live.js` also refreshes the open screen when the local day changes.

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

## V7 modules

- `src/today/agenda.js` builds the Today agenda: overdue and due-today reminders and tasks, today's habits, and the next seven days. Rows (`src/ui/components/agendaRow.js`) complete in place or move to tomorrow.
- `src/today/capture.js` reads one line of text with fixed rules (no AI): a signed or trailing amount makes money, "tomorrow", weekdays and dates set a day, a time makes a reminder, `!` or `urgent` marks high priority, and prefixes force the type (`task:`, `remind:`, `expense:` / `paid:`, `income:` / `received:`, `note:` / `journal:`). `src/ui/components/capture.js` shows the preview and the rules that fired before anything is saved.
- `src/tasks/tasks.js` adds repeating tasks (every day, every weekday, every week, every month). Completing one stores a completed copy for the record and moves the task to its next date after today, in one transaction.
- `src/finance/insights.js` computes month spending, comparison with last month, category shares, a six-month series, and a simple month-end estimate. `src/ui/views/moneyInsights.js` draws it on Money.
- `src/goals/personal.js` `goalTaskProgress` counts tasks linked to a goal.
- `src/core/prefs.js` keeps device preferences (start screen, Today section order and visibility, recent searches) in `localStorage`. They are not part of backups.



## Backup

`src/core/backup/backup.js` exports format 1 (`dbVersion: 4`, including the Personal OS stores) inside the password-protected format 2 wrapper and records `backup:last` in `meta`. Version 1 and 3 backups still verify; their missing stores restore as empty. Restore validates first, then replaces stores in one transaction. A failed restore aborts and leaves the previous records. Dashboard and Settings show the last recorded export.

Since v6.1, backups also record `appVersion`, and the encrypted wrapper shows `dbVersion` and `appVersion` without the password. Restore in Settings runs in this order:

1. Read the file (`inspectBackupFile`). Empty, truncated, and non-My Assistant files are refused with a plain message. So is a backup from a newer version, before any password is asked for.
2. Ask for the password if the file is encrypted.
3. Validate every record.
4. Show `src/ui/restoreReview.js`, which lists records on this device and in the backup for each area.
5. Download a safety copy of the current records if the device has any.
6. Replace the records in one transaction.

Refusal messages are styled as warnings and scrolled into view.

## Performance (v7.0)

Under 4x CPU throttling (`tests/e2e/perf-stress.cjs`), V6.1 opened Today in 1,051 ms, Habits in 1,135 ms and Money in 1,290 ms (1,597 ms right after load). The background alert check took 285 to 574 ms. The causes and fixes:

- Date helpers built and parsed `Date` objects for every day of every habit. `src/progress/dates.js` now does day arithmetic on day numbers.
- Money rebuilt each account's history by scanning all ledger rows per account. It now indexes rows by account once.
- The rules engine ran in full on every data event, read all finance data for the budget rule, and read the notifications store twice per notice. It is now single-flight (one run at a time; events during a run cause one more run afterwards) and reads only what each enabled rule needs.

After the fixes, the same run measures Today 495 ms, Habits 692 ms, Money 418 ms, and the alert check 2 to 4 ms.

## Performance (v6.1)

Measured with 6,408 finance operations, 3,000 journal entries, 100 habits, 10,000 completions, and 500 milestones:

- Life Timeline indexes ledger, savings, and debt rows by operation ID. Before, it scanned every row for each operation.
- Finance activity shows 100 transactions at a time, with "Show more".
- Habit statistics reuse one grouping of completions per habit.
- Search reads records once per panel.
- The first rule check after start waits for the browser to be idle.

## PWA

Manifest, icons, and the service worker are present. Since v7.0 the service worker caches every module the app imports, which `tests-v7.html` checks by crawling imports from `src/main.js`. This is a browser PWA, not a native Android package.
