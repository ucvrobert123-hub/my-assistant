# Development Status

- Version: 7.0 (Total Revolution: redesign, Today agenda, quick capture, repeating tasks, Money insights, performance)
- Branch: `main` (developed on `feature/total-revolution`)
- Previous: V6.1 at `229db8bdb0b12e4ccc7977538909e55630f272d5` (rollback point)
- Earlier: V6.0 at `99f1dd3`
- Previous stable: V5.10 at `bcadbb61a93cda66dade94f800eabde563faa93f`
- Recovery point: `recovery/v5.2-8df8d58` at `8df8d587cc0ffd20fa3290cf1afd408cba255ccc`
- Local project: `C:\Users\Fasswhole\Documents\GitHub\my-assistant`
- Desktop copy: `C:\Users\Fasswhole\Desktop\MY ASSISTANT`

## Completed

- Finance sections render Goals, Budgets, Debts, and Reports
- New financial activity is EUR only
- Historical non-EUR records are preserved and not converted
- Amount parser accepts `12.50`, `12,50`, `1.000,50`, and `12,345`
- Account edit and archive, transfer validation, and non-silent duplicate writes
- Debt principal and paid-to-date come from opening debt entries
- Reports separate income, operating expenses, debt repayments, adjustments, savings allocations, and net cash flow
- Event listeners refresh live views and are removed on navigation
- Planning can edit, complete, reopen, and delete tasks and routines
- Personal goals validate dates and emit events
- Journal period picker and personal-goal timeline entries
- Shopping confirmations, persisted list selection, and reversed purchase history
- Search and Quick Add open the actual creation workflows
- Health no longer embeds Shopping
- AI assistant, provider settings, and proxy removed
- Global two-tap floating Search control
- Armed Search icon resets after 2.5 seconds
- Paper & Ink visual system
- Search opens the matching edit screen
- Dashboard and Settings show last backup
- Update banner asks to install the new version
- Appearance option for Light, Dark, or System
- Shorter Dashboard with Today, due items, and backup first
- Finance Goals, Debts, and Reports open by default
- Income and expense correction that keeps ledger history
- Password-protected backup export; older unencrypted files still restore
- Phone navigation includes Planning; More opens Shopping, Reminders, and Journal first
- Header Search removed; floating Search and desktop Search remain
- Health slides replaced with an on-page summary
- New compass app icon
- Dated planning items notify from 3 days ahead until completed or deleted
- Dashboard focuses on goals, food, and today's spending
- Shared visual polish for spacing, touch targets, overlays, Search, and theme switching
- Personal edition for Robert with a single automatic owner profile
- Quick Add Expense and Income list only active EUR accounts
- Income and expense correction reverses and replaces in one IndexedDB transaction
- Finance Available EUR shows unallocated money after savings allocations
- Savings goal progress is capped at 100% on Dashboard, Goal Center, and Finance
- Personal OS (v6.0): Progress Journal, Consistency, Milestones, Reality Check, with Dashboard, Search, Quick add, Life Timeline, calendar, and habit reminders
- IndexedDB version 4 with four new stores; safe upgrade from V5.10 with rollback on failure
- Backups include the new stores; V5.10 and older backups still restore
- Personal OS test page with temporary databases, plus headless upgrade, UI, and load scripts in `tests/e2e/`
- v6.1: newer database and backup guard, restore review with safety copy, cross-tab refresh, diacritic- and order-insensitive search, journal, habit, milestone, and Reality Check corrections, large-history performance, AA contrast fixes, `tests-v61.html`, `v61-browser.cjs`, and `perf-v61.cjs`
- v7.0: Paper & Ink second edition shell with More hub and a hue per area; Today agenda with complete in place and move to tomorrow; rule-based quick capture with a visible preview; repeating tasks; Plan tabs; Reminders agenda; Money insights with a labelled estimate; goal task progress; weekly review progress slide; keyboard shortcuts; Personalize settings; Life Timeline grouping; period picker; performance fixes under 4x CPU throttling; full offline cache; `tests-v7.html`, `v7-browser.cjs`, `perf-stress.cjs`; real V6.0 and V6.1 backup fixtures
- Service worker cache `my-assistant-v7.0`
- v7.1: financial planning on Money, Health Progress, personal calendar events, Life Analytics, local backup history, service-worker notifications while the app can run, manifest shortcuts. Database version 4 unchanged. Cache `my-assistant-v7.1`
- v7.2: password-protected download checked before save, restore from a chosen file after site data is cleared, service-worker notifications with a stable tag, missed-notice recovery when the app opens again, calendar-event reminders. No push server. Database version 4 unchanged. Cache `my-assistant-v7.2`. Not published, because the throttled 2 s check failed.

## Partial

- Older backup files exported before v5.6 remain unencrypted
- Owner Brave / GitHub Pages IndexedDB was not opened or modified from this isolated browser session
- Historical `conversations` rows, if present, stay stored and unused

## Not started or blocked

- Native Android package
- Newer-database guard in V5.10 and older (released versions cannot be changed)
- Sync of the Windows local clone and Desktop copy (unreachable from the cloud environment)
- Background push for habit reminders (needs a push server)
