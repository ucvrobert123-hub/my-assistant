# Implementation Log

## 2026-12-27 — Omega start

- Inspected V4.2 on `main` at `efd8ce8`
- Created branch `feature/omega-os`
- Tagged `v4.2-checkpoint`
- Did not modify `main`

## 2026-12-27 — Version 5.0 foundation

Why: the product needed planning, reminders, shopping lists, notifications, search, and an honest assistant layer without resetting user data.

Files added or changed include IndexedDB version 3 stores, events, reminders, tasks, shopping lists, notifications, rules, assistant modules, and new views.

## 2026-12-27 — Version 5.0 validation

- Repaired reminder edits, empty API-key saves, RON debt opening currency, stray `null` text, and shopping list focus
- Cache bumped to `my-assistant-v5.0.1`
- Validation commit: `669fb70`

## 2026-12-27 — Version 5.1 evolution

Why: V5.0 still had long-form Save placement, Goal Center reloads, immediate shopping-list creation from Search, EUR-only checkout UI, a fixed assistant context, missing finance events, and no deterministic daily plan.

Implemented:

- Sticky form sheets in `src/ui/components/forms.js` and `src/styles/components.css`
- Goal Center in-place refresh
- Named shopping-list form from Search and Quick add
- Checkout uses every account and the selected account currency
- `src/planning/daily.js` and Planning/Dashboard daily-plan summaries
- `src/ai/retrieval.js` query-aware local matches
- Provider timeout, retry, rate-limit handling, Test connection, Clear saved key, optional proxy URL
- `tools/ai-proxy.ps1` for a local key-hiding proxy
- Finance service emits after successful writes
- Dashboard event refresh and interval cleanup
- Task-due and Sunday weekly-review notifications
- Extra assistant tools: budgets, daily plan, weekly review, goal update
- Cache bumped to `my-assistant-v5.1`

Validation used isolated Cursor-browser records, then restored the previous isolated baseline: account `Keep EUR`, weight `81 kg` on `2026-12-27`, default shopping list.

Known limitations:

- No AI provider is configured
- Direct browser calls to many model APIs fail without a proxy
- Background push is not implemented
- Native Android packaging is not built

## 2026-12-27 — Version 5.3

Why: the owner removed the AI assistant and asked for a global two-tap floating Search control.

- Removed assistant UI, provider, retrieval, tools, proxy, and Settings provider panel
- Startup deletes obsolete `ai:config` and `ai:secret` only
- Historical `conversations` rows stay stored and unused
- Floating Search uses idle / armed / open states
- Search covers stored finance, planning, shopping, journal, and health records
- Cache bumped to `my-assistant-v5.3`

## 2026-12-27 — Version 5.4

- Replaced the dark gold shell with Paper & Ink
- Search opens the matching edit screen
- Export records `backup:last`; Dashboard and Settings show last backup
- Update banner asks to install the new version
- Cache bumped to `my-assistant-v5.4`

## 2026-12-27 — Version 5.5

- Added Light, Dark, and System appearance
- Dark mode uses the Ink palette
- Cache bumped to `my-assistant-v5.5`

## 2026-12-27 — Version 5.6

- Shortened Dashboard so Today, due items, backup, and daily shortcuts sit first
- Opened Finance Goals, Debts, and Reports and replaced treasury wording
- Added Correct for income and expenses; Reverse still keeps history
- Password-protected backup export with restore of older format-1 files
- Phone bottom bar includes Planning; More lists Shopping, Reminders, and Journal first
- Cache bumped to `my-assistant-v5.6`

## 2026-12-27 — Version 5.7

- Removed the header Search button beside Add and Alerts
- Replaced Health slideshows with a daily summary on the Health page
- Replaced the MA icon with a compass mark
- Dated tasks and reminders notify 3 days ahead, daily, then several times on the due date until done or deleted
- Dashboard now leads with goals, food eaten, and today's spendings
- Cache bumped to `my-assistant-v5.7`

## 2026-12-28 — Version 5.8

- Polished shared Paper & Ink components without changing Dashboard layout
- Raised touch targets, aligned overlays, Search, forms, and empty states
- Theme switching now eases between Paper and Ink and still respects reduced motion
- Cache bumped to `my-assistant-v5.8`

## 2026-12-28 — Version 5.9

- Personal edition for Robert: one automatic owner profile, no login, no multi-user setup
- Header shows Robert beside Add and Alerts
- Quick Add Expense and Income list only active EUR accounts
- Transaction correction now reverses and replaces in one IndexedDB transaction
- Cache bumped to `my-assistant-v5.9`

## 2026-12-28 — Version 5.10

- Finance Available EUR now subtracts savings allocations from active EUR balances
- Account balance stays visible beside the unallocated amount
- Savings goal rings cap displayed progress at 100%, matching Dashboard and Goal Center
- Cache bumped to `my-assistant-v5.10`

## 2026-12-28 — Version 6.0 Personal OS

Why: the app tracked money, health, and plans, but not progress over time. Personal OS adds four modules that record it from the owner's own entries, without AI or external services.

- Confirmed `main`, `origin/main`, and `origin/feature/omega-os` at V5.10 `bcadbb6` before starting
- IndexedDB version 4: `journal_entries`, `habits`, `habit_completions`, `milestones` with indexes; the upgrade only creates and rolls back on failure
- Progress Journal, Consistency, Milestones, Reality Check screens in the Paper & Ink design (Light, Dark, System)
- Dashboard panel, two-tap Search, Quick add, Life Timeline, Activity Calendar, and rules engine integration
- Journal notes from before v6.0 shown in the Progress Journal and moved into the new store on edit
- Backups at `dbVersion: 4`; per-version checksums keep version 1 and 3 backups valid; new-record validation
- Life Timeline groups by local date instead of UTC
- `tests-personal-os.html` with temporary databases; `tests/e2e/` scripts for suites, UI, real V5.10 upgrade, and load; real V5.10 encrypted backup fixture
- Cache bumped to `my-assistant-v6.0`

## 2026-12-28 — Version 6.1 quality cycle

Why: before more features, newer data had to be impossible to damage, restores had to be reviewable, and the Personal OS results, search, and large histories had to be correct and fast. No new features, no AI, no login. EUR stays the only currency for new money.

Started from `main` at `99f1dd3` (V6.0). Database version stays `4`.

- `b335ee3`, newer-database guard:
  - `src/core/version.js`;
  - `DatabaseTooNewError`, `probeDatabase`, the `app:schema` data-format check, and the 5 s blocked-open wait in `src/core/db/client.js`;
  - the block screen in `src/ui/compatibility.js`, called from `src/main.js`.
- `b13d509`, restore:
  - newer, empty, truncated, foreign, duplicate, and invalid backups refused with plain messages (`src/core/backup/validation.js`, `backup.js`);
  - `appVersion` in backups;
  - the review dialog `src/ui/restoreReview.js`;
  - the safety copy before replacing (`src/ui/views/settingsView.js`).
- `b08e391`: refresh across tabs on the `my-assistant-data` BroadcastChannel (`src/core/events.js`), and when the day changes (`src/core/live.js`).
- `f4c056a`: search folds diacritics (`foldText`) and drops stale results (`src/ui/shell.js`); editing a journal entry keeps its date.
- `8724cb7`, corrections and clearer forms and status:
  - habits: start date not after recorded completions; frequency hint; "–" before the start;
  - milestones: `completedValue`, future dates refused, start moved back on an earlier completion, status labels, filters, and grouping;
  - Reality Check: like-for-like month-to-date and "How this is calculated";
  - Progress Journal: optional fields collapsed.
- `3f890e1`: every search screen matches all words in any order (`matchesWords`).
- `aa157ee`: `tests-v61.html`, run in four time zones by `tests/e2e/run-suites.cjs`.
- `e28438b`, performance with unchanged results:
  - Life Timeline indexes rows by operation (`src/journal/journal.js`);
  - Finance shows 100 transactions per page (`src/ui/views/financeView.js`);
  - cached completion grouping (`src/progress/consistency.js`);
  - one record read per Search panel (`src/commands/registry.js`);
  - first rule check when idle (`src/ui/shell.js`).
- `e04a810`: AA contrast for chart, sidebar, and footer labels in Light; the desktop header is a `header` landmark.
- `eebae4a`: `tests/e2e/v61-browser.cjs` (real-browser guard, V5.10, restore, tabs, paging, layouts, axe) and `tests/e2e/perf-v61.cjs`.
- `23f7008`: restore refusal messages are styled as warnings and scrolled into view.
- Cache bumped to `my-assistant-v6.1`.

## 2026-12-28 — Version 7.0 Total Revolution

Developed on `feature/total-revolution`, started from `main` at `229db8b` (V6.1). Database version stays `4` and data format `1`; new task fields are optional.

- `fff72a3`, shell, Today and performance:
  - Paper & Ink second edition: rebuilt tokens, layout and components, system fonts, a hue per area (`src/styles/`);
  - grouped desktop sidebar with Search and Quick add, five-item phone bar, More hub (`index.html`, `src/ui/shell.js`, `src/ui/views/moreView.js`);
  - Today agenda with complete in place and move to tomorrow (`src/today/agenda.js`, `src/ui/components/agendaRow.js`, `src/ui/views/dashboardView.js`);
  - rule-based quick capture with a preview that names the rules used (`src/today/capture.js`, `src/ui/components/capture.js`);
  - repeating tasks (`src/tasks/tasks.js`); keyboard shortcuts (`src/ui/shortcuts.js`); device preferences (`src/core/prefs.js`);
  - performance: day arithmetic on day numbers (`src/progress/dates.js`), Money account history indexed once, single-flight rules engine that reads only what each rule needs (`src/rules/engine.js`); `tests/e2e/perf-stress.cjs` with CPU throttling.
- `5e41985`, modules:
  - Plan tabs and repeating tasks; Reminders agenda;
  - Money: hero with Available to spend, Record expense as the one primary action, spending insights with a labelled estimate (`src/finance/insights.js`, `src/ui/views/moneyInsights.js`), grouped menus;
  - personal goals show linked task progress and Add task for this goal (`src/goals/personal.js`, `src/ui/views/goalCenterView.js`);
  - weekly review adds a Personal progress slide;
  - Settings: Personalize (start screen, Today sections and order, shortcuts, recent searches), clearer Backup and restore, About;
  - quick capture fixes for "+2100 salary" and prefixed whole numbers; repeating tasks always move past today;
  - `tests-v7.html` (61 checks) run in four zones; cache `my-assistant-v7.0` with every module listed.
- `c42f100`, polish and browser checks:
  - quick capture keeps focus when Today redraws;
  - Life Timeline grouped by day, week or month with counts; period picker with previous, now and next;
  - control-only rows read as toolbars;
  - `tests/e2e/v7-browser.cjs` (Today, Plan, keyboard, Settings, restore of real V6.0, V6.1 and V5.10 backups, offline, layouts, axe);
  - real encrypted V6.0 and V6.1 backup fixtures built with the released code (`tests/e2e/make-v6-fixtures.cjs`, `tests/fixtures/`).
- `ba2baa1`: the chosen quick-capture type is filled in ink with a check mark; at most three toasts show at once; documentation and test results.
- Final commit: capture placeholders shortened so they are not cut off on phones; `tests/e2e/sw-update.cjs` checks that an installed V6.1 updates in place to v7.0.
