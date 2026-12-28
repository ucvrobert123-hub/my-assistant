# Test Results

Date: 2026-12-28  
Build: v6.0 Personal OS  
Environment: headless Chrome driven by Playwright 1.49.1, app served at `http://127.0.0.1:8765/`, fresh temporary browser profile for every run.  
No real browser data was opened. The Personal OS suite only used temporary `my-assistant-test-…` databases and deleted them.

## Summary

| Suite | Result |
| --- | --- |
| `tests.html` (existing, unchanged) | 60 passed, 0 failed |
| `tests-personal-os.html`, Europe/Bucharest | 161 passed, 0 failed |
| `tests-personal-os.html`, UTC | 161 passed, 0 failed |
| `tests-personal-os.html`, Pacific/Kiritimati (UTC+14) | 161 passed, 0 failed |
| `tests-personal-os.html`, America/Los_Angeles | 161 passed, 0 failed |
| `tests/e2e/personal-os-ui.cjs` (390×844 and 1280×800) | 112 passed, 0 failed |
| `tests/e2e/v510-upgrade.cjs` (real V5.10 code `bcadbb6` → v6.0) | 14 passed, 0 failed |
| `tests/e2e/perf.cjs` | every screen under 300 ms with 3,000 entries, 5,161 completions, 150 milestones |

## Personal OS suite (`tests-personal-os.html`)

- Dates (12): local today around midnight, timestamps to local day, month ends, leap years 2028/2027/2000/1900, daylight saving changes, Monday weeks, invalid dates, month clamping, presets
- Consistency statistics (31): daily rates with today not counted as missed, streaks, 3× per week measured per week, the running week, a 4-day first week, a quota habit started today, weekly habits, chosen weekdays and rest days, every-N-days, pauses, archive, end dates, a mid-month start, leap-year February, month boundaries, weekly targets, partial sessions, heatmap states, empty data, today overview, habit reminders
- Validation (26): required fields, real dates, link cleaning, image type, frequencies, completion dates, partial values, pause/archive history, milestone sources and progress, euro amounts with the app's parser, weight source, timeline durations
- Reality Check (19): empty data, 30-day comparison, no comparison before records began, plural wording, records-only achievements, determinism, finance balance and month figures, emergency fund, complete-month comparison, RON note, habit and weight observations, period and source on every observation, no bare percentages or judgement words, 29 February and 31st windows
- Migration (14): a V5.10-shaped database (24 stores, version 3) upgrades to version 4 with every record unchanged, existing and new indexes, reopen is a no-op, an injected failure leaves version 3 with every record, the next open succeeds, a fresh install creates all 28 stores
- Progress Journal data (14), Consistency data (11), Milestone data (6), Search (4)
- Backup (24, including the final clean-up check): export with the new stores at `dbVersion: 4`, 8-character password rule, encrypted text hidden, wrong password rejected, restore of every store exactly, relationships (completions, links, milestone sources) and milestone progress after restore, a real encrypted V5.10 backup decrypts, validates, and restores with the new stores empty, version 1 and plain version 3 backups validate, tampered, orphaned, and invalid-date files rejected, unknown version rejected, a failed restore changes nothing, temporary databases deleted

## UI walkthrough (`tests/e2e/personal-os-ui.cjs`)

At 390×844 and 1280×800, locale en-GB, time zone Europe/Bucharest: empty states of all four modules and the Dashboard panel; journal create with a validation error, edit, delete with confirmation, text, type, and importance filters; habit create (daily and 3× per week), complete, undo, log session, period picker, detail with calendar and history, pause, resume, delete; milestone create (done-or-not and linked to a habit), complete with date, link a journal entry, Completed filter, delete; Reality Check areas and achievements; two-tap Search finding and opening a journal entry and a habit; Dashboard figures; Dark on every new screen; System following the device; no horizontal overflow on new and existing screens; no `null`, `undefined`, or `NaN` text; no console errors.

Screenshots and recordings of this run are listed in the project report.

## Real V5.10 upgrade (`tests/e2e/v510-upgrade.cjs`)

The V5.10 code from `bcadbb6` recorded an account, income, expense, savings goal and allocation, a journal note, weights, a workout, and a reminder, then exported an encrypted backup (saved as `tests/fixtures/v5.10-backup.json`). v6.0 then opened the same database: version 4, every store's record count unchanged, every `meta` row kept, new stores and indexes present, the V5.10 note shown as a General note and moved once on edit, a habit and completion recorded, Reality Check reading the finance records, reopen kept everything, no console errors.

## Load (`tests/e2e/perf.cjs`)

Dashboard 129 ms, Progress Journal 119 ms, Consistency 152 ms, Milestones 108 ms, Reality Check 110 ms, Life Timeline 67 ms, Activity Calendar 103 ms, search 96 ms, habit detail 276 ms.

## Previous results (V5.10)

Build: V5.10  
Environment: isolated Cursor browser at `http://127.0.0.1:8765/`  
Owner Brave / GitHub Pages data was not opened.

### Unit checks (`tests.html`)

All 60 checks passed.

Existing money, backup, planning, appearance, Search, owner, and correction checks remained green. New checks covered:

- available EUR subtracts savings allocations
- available EUR ignores archived balances
- Finance Available EUR uses unallocated funds
- savings rings cap displayed progress at 100

### Live checks

- Isolated year simulation: account balance €11,573.00, Weekly reserve €4,186.00, Available EUR €7,387.00
- Finance hero and Available EUR card both showed €7,387.00, with balance €11,573.00 still visible
- Goals & Budgets still showed Unallocated €7,387.00
- Weekly reserve ring showed 100% on Finance and Dashboard after the €4,000.00 target was passed
- Keep EUR account card still showed the €11,573.00 ledger balance
- Phone 390 px Finance had no horizontal overflow
- Settings showed v5.10

### Isolated data after verification

- Simulated 2026 year remains in the isolated Cursor browser only
- Owner Brave / GitHub Pages IndexedDB was not opened or modified
