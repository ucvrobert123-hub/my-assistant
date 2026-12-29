# Test Results

## v7.2 downloadable backup and phone notifications

Date: 2026-12-29  
Build: v7.2 on local `main`, cache `my-assistant-v7.2`, database version 4, data version 1.  
Environment: headless Chrome 157.0.8103.50, Playwright 1.49.1, fresh temporary profiles. The owner's `my-assistant-db` was not opened. No Android phone, emulator, or `adb` was available. Chrome notification checks on this VM are not Android Chrome checks.

| Command | Result |
| --- | --- |
| `node tests/e2e/run-suites.cjs`: `tests.html` | 60 passed, 0 failed |
| the same run: `tests-personal-os.html` in four zones | 161 passed, 0 failed in each zone |
| the same run: `tests-v61.html` in four zones | 84 passed, 0 failed in each zone |
| the same run: `tests-v7.html` in four zones | 61 passed, 0 failed in each zone |
| the same run: `tests-v71.html` in four zones | 28 passed, 0 failed in each zone |
| `node tests/e2e/personal-os-ui.cjs` | 112 passed, 0 failed |
| `node tests/e2e/v61-browser.cjs` | 98 passed, 0 failed |
| `node tests/e2e/v510-upgrade.cjs` | 14 passed, 0 failed |
| `node tests/e2e/v7-browser.cjs` | 125 passed, 0 failed |
| `node tests/e2e/v71-browser.cjs` | 13 passed, 0 failed |
| `node tests/e2e/sw-update.cjs` | 10 passed, 0 failed; installed V6.1 updated in place to v7.2 |
| `node tests/e2e/backup-file.cjs` | 10 passed, 0 failed; the downloaded file restored the task after site data was cleared |
| `node tests/e2e/chrome-notify.cjs` | 17 passed, 0 failed on this Linux Chrome |
| `node tests/e2e/perf.cjs` | all screens under 2 s (253–587 ms) |
| `node tests/e2e/perf-v61.cjs` | all screens and searches under 2 s; Progress 1,881 ms; cold start 1,113 ms |
| `THROTTLE=4 node tests/e2e/perf-stress.cjs` | failed the unchanged 2 s limit: Dashboard 2,362 ms, Habits 2,321 ms |

Same-condition comparison on this VM, same scripts:

| Check | v7.0 backup on port 8772 | v7.2 |
| --- | --- | --- |
| `perf.cjs` | pass, 206–662 ms | pass, 253–587 ms |
| `perf-v61.cjs` | first run Progress 2,094 ms; rerun pass, Progress 1,274 ms | pass, Progress 1,881 ms |
| `THROTTLE=4 perf-stress.cjs` | Dashboard 2,986 ms, Habits 2,470 ms, eager Dashboard 2,002 ms, eager Calendar 2,452 ms | Dashboard 2,362 ms, Habits 2,321 ms |

The 2 s limit was not changed. The throttled check failed on both builds. v7.2 was not slower than v7.0 in that run, but the check still failed, so this build was not published. `origin/main` remains v7.0 `e602841`. Local `main` still contains v7.1 `76daaad`.

A v7.0 encrypted backup restored into v7.2. A v7.2 encrypted backup restored into v7.0 and kept the plan and event rows. Database version stayed 4.

## v7.1 Personal OS

Date: 2026-12-29  
Build: v7.1 on `main`, cache `my-assistant-v7.1`, database version 4, data version 1.  
Environment: headless Chrome, Playwright 1.49.1, fresh temporary profiles, `my-assistant-test-…` databases. The owner's `my-assistant-db` was not opened.

| Command | Result |
| --- | --- |
| `node tests/e2e/run-suites.cjs`: `tests.html` | 60 passed, 0 failed |
| the same run: `tests-personal-os.html` in four zones | 161 passed, 0 failed in each zone |
| the same run: `tests-v61.html` in four zones | 84 passed, 0 failed in each zone |
| the same run: `tests-v7.html` in four zones | 61 passed, 0 failed in each zone |
| the same run: `tests-v71.html` in four zones | 27 passed, 0 failed in each zone |
| `node tests/e2e/personal-os-ui.cjs` | 112 passed, 0 failed |
| `node tests/e2e/v61-browser.cjs` | 98 passed, 0 failed |
| `node tests/e2e/v510-upgrade.cjs` | 14 passed, 0 failed |
| `node tests/e2e/v7-browser.cjs` | 125 passed, 0 failed |
| `node tests/e2e/v71-browser.cjs` | 13 passed, 0 failed |
| `node tests/e2e/sw-update.cjs` | 10 passed, 0 failed; installed V6.1 updated in place to v7.1 |
| `node tests/e2e/perf.cjs` | all screens under 2 s (156–731 ms) |
| `node tests/e2e/perf-v61.cjs` | all screens and searches under 2 s; cold start 1,100 ms |
| `THROTTLE=4 node tests/e2e/perf-stress.cjs` | see the stress note below |

Version literals in `tests-v61.html` and `tests/e2e/v61-browser.cjs` were changed from 7.0 to 7.1. No check was removed or relaxed. `v7-browser.cjs` also opens Life Analytics in the layout pass.

Stress note: on this shared VM, `perf-stress.cjs` exceeded the 2 s limit on both the protected v7.0 backup and the v7.1 build. A v7.0 run failed with Progress 2,862 ms and Habits 2,278 ms. The last v7.1 run failed with Habits 2,099 ms and Milestones 2,156 ms. Earlier v7.1 runs on the same VM also exceeded 2 s. The unthrottled load checks stayed under 2 s. The 2 s limit was not changed. Because this relevant check did not pass, the build was not published to `main`.

## v7.0 Total Revolution

Date: 2026-12-28  
Build: v7.0 (`feature/total-revolution`, cache `my-assistant-v7.0`), the released code. The table is the last full run, made after the final code change (shorter capture placeholders).  
Environment: same as v6.1 below: headless Chrome, Playwright 1.49.1, axe-core 4.10.2, shared 4-core Linux VM, fresh temporary browser profiles and `my-assistant-test-…` databases. V6.1 (`229db8b`) was served on port 8767 and V6.0 (`99f1dd3`) on 8768 for comparisons and fixtures.

| Command | Result |
| --- | --- |
| `node tests/e2e/run-suites.cjs`: `tests.html` | 60 passed, 0 failed |
| the same run: `tests-personal-os.html` in Europe/Bucharest, UTC, Pacific/Kiritimati, America/Los_Angeles | 161 passed, 0 failed in each zone |
| the same run: `tests-v61.html` in the same four zones | 84 passed, 0 failed in each zone |
| the same run: `tests-v7.html` (new) in the same four zones | 61 passed, 0 failed in each zone |
| `node tests/e2e/personal-os-ui.cjs` | 112 passed, 0 failed |
| `node tests/e2e/v61-browser.cjs` | 98 passed, 0 failed |
| `node tests/e2e/v510-upgrade.cjs` (real V5.10, then v7.0) | 14 passed, 0 failed |
| `node tests/e2e/v7-browser.cjs` (new) | 125 passed, 0 failed |
| `node tests/e2e/sw-update.cjs` (new: installed V6.1 updates in place) | 10 passed, 0 failed (also 3 earlier runs and 1 recorded run, all 10/10) |
| `node tests/e2e/perf.cjs` | all screens under 2 s (142–442 ms) |
| `node tests/e2e/perf-v61.cjs` | exit 0: all screens and searches under 2 s |
| `THROTTLE=4 node tests/e2e/perf-stress.cjs` (new) | exit 0 (and in three earlier runs) |

Every command was run as `NODE_PATH=/tmp/pw/node_modules node …`. Version literals in `tests-v61.html` and `v61-browser.cjs` were changed from 6.1 to 7.0; no check was removed or relaxed. `v7-browser.cjs` passed 125/125 in six full runs, including two recorded ones.

`tests-v7.html` checks: day arithmetic against `Date` across daylight saving and leap years; quick capture rules; the Today agenda; repeating tasks in a temporary database; goal task progress; Money insights against the ledger totals; device preferences and recent searches; command search; and that every module imported from `src/main.js` is in the service worker list and loads.

`v7-browser.cjs` checks:

- Today: opens first; quick capture of an expense (recorded on the account, Reverse from the toast keeps history), a reminder, and a type changed by a chip, with the reasons shown; typing keeps focus while Today redraws; complete in place, Undo, move to tomorrow; More lists every other area.
- Plan: Today, Upcoming, Anytime and Done tabs with counts; completing a repeating task keeps a done copy and moves it to the next day; task menu and edit form. Reminders lists and reschedules. Money shows Available to spend, category shares, a labelled estimate, Record expense, and Activity Log search. A goal lists its linked tasks.
- Keyboard: `?`, `g` then `m` or `p`, `n`, `/`; nothing fires while typing. Settings: a hidden Today section stays hidden, the chosen start screen opens after a reload, preferences survive a reload.
- Backups: a real encrypted V6.0 backup restored through Settings with the review naming its version, and its journal entry (diacritics intact), expense, habit and task back; real V6.1 and V5.10 backups restored with Today opening cleanly; a wrong password is refused and changes nothing.
- Offline: the cache is filled on the first visit; with the network off, Today, Money, Plan, More, Progress and Settings open.
- Layouts at 390×844, 844×390, 820×1180, and 1440×900 on 16 screens: no sideways scrolling, no `null`, `undefined`, or `NaN`, no console errors.
- axe-core in Light and Dark at phone and desktop width on nine screens and the capture preview: no serious or critical issues.

`sw-update.cjs` serves the real V6.1 code and then the current build from the same address. V6.1 takes control and saves a task named "Plătește factura la gaz"; after the switch V6.1 shows "A new version is ready. Tap to update."; tapping reloads into v7.0 Today with the task kept (diacritics and priority intact), the database still at version 4, only the `my-assistant-v7.0` cache left, the task under Next 7 days and in Plan Upcoming, and Today opening offline afterwards.

After publishing, a smoke run against the live site (https://ucvrobert123-hub.github.io/my-assistant/) in a fresh profile at 390×844 passed 10 of 10 checks: Today opens; the phone bar has Today, Money, Plan, Health, More; capture proposes an expense; Money, Plan and More open; Settings shows v7.0; the `my-assistant-v7.0` cache holds 97 files; Today reopens offline; no console errors.

### Load

`perf-v61.cjs` (6,408 operations, 3,000 journal entries, 100 habits, 10,000 completions, 500 milestones), final run: screens 110–924 ms, cold start 945 ms, searches 578–810 ms. Backup of 6.3 MB: build 515 ms, encrypt 569 ms, decrypt and validate 1,169 ms.

`perf-stress.cjs`, final run on a busier VM: screens 146–1,769 ms (Habits 1,769 ms, Milestones 1,512–1,552 ms, Today 866–1,154 ms, Money 871–929 ms), cold start 1,268 ms, searches 1,163–1,496 ms, alert check 10–23 ms; backup decrypt and validate 3,941 ms.

`perf-stress.cjs` runs the same data with Chrome's CPU slowed 4x. V6.1 and v7.0 were run alternately on the same VM, twice each:

| | V6.1 run 1 | V6.1 run 2 | v7.0 run 1 | v7.0 run 2 |
| --- | --- | --- | --- | --- |
| Result | exit 1 | exit 1 | exit 0 | exit 0 |
| Today | 1,440 ms | 1,435 ms | 736 ms | 1,039 ms |
| Habits | 1,920 ms | 1,792 ms | 1,486 ms | 1,617 ms |
| Money | 2,934 ms | 2,116 ms | 934 ms | 883 ms |
| Money right after load | 2,306 ms | 1,927 ms | 661 ms | 633 ms |
| Background alert check | 420–1,250 ms | 340–873 ms | 7–10 ms | 5–6 ms |
| Cold start | 1,078 ms | 911 ms | 1,070 ms | 529 ms |
| Searches | 912–1,122 ms | 728–927 ms | 802–986 ms | 585–1,066 ms |
| Backup decrypt and validate | 3,715 ms | 3,300 ms | 1,972 ms | 2,765 ms |

Earlier in the day, on a quieter VM, the same comparison measured V6.1 Today 1,051 ms, Habits 1,135 ms and Money 1,290 ms against v7.0 495, 692 and 418 ms. Timings on this shared VM vary by up to 2x between runs; the comparison above is the fair one because the runs alternated. Habits is the heaviest v7.0 screen. The 2 s limit was kept.

### Found and fixed by these tests

- Quick capture lost focus when another change redrew Today.
- "+2100 salary" was read as a task because of the year guard.
- Plan showed the text "null" in its side column.
- The chosen quick-capture type was hard to tell apart; it is now filled in ink with a check mark.
- Many quick notices could pile up; at most three show at once.

## v6.1 quality cycle

Date: 2026-12-28  
Build: v6.1 (`main`, cache `my-assistant-v6.1`)  
Environment: headless Chrome driven by Playwright 1.49.1 and axe-core 4.10.2 on a shared 4-core Linux VM. The app was served at `http://127.0.0.1:8765/`, and V5.10 at `http://127.0.0.1:8766/v510` on the same origin as v6.1. Every run used a fresh temporary browser profile and `my-assistant-test-…` databases. No real browser data was opened.

| Command | Result |
| --- | --- |
| `node tests/e2e/run-suites.cjs`: `tests.html` (unchanged) | 60 passed, 0 failed |
| the same run: `tests-personal-os.html` (unchanged), in each of Europe/Bucharest, UTC, Pacific/Kiritimati, and America/Los_Angeles | 161 passed, 0 failed |
| the same run: `tests-v61.html` (new), in the same four zones | 84 passed, 0 failed |
| `node tests/e2e/personal-os-ui.cjs` (unchanged) | 112 passed, 0 failed |
| `node tests/e2e/v510-upgrade.cjs` (real V5.10 `bcadbb6`, then the current build) | 14 passed, 0 failed |
| `node tests/e2e/v61-browser.cjs` (new) | 98 passed, 0 failed |
| `node tests/e2e/perf.cjs` (V6.0 load set) | all screens under 2 s |
| `node tests/e2e/perf-v61.cjs` (new, larger load set) | exit 1: one screen over 2 s in the last run, see below |

Every command was run as `NODE_PATH=/tmp/pw/node_modules node …`.

`v61-browser.cjs` checks:

- Newer database (version 5), at 390×844 and 1440×900:
  - the block screen appears with no navigation;
  - it names both versions and says nothing changed;
  - it does not scroll sideways, and changing the address opens nothing;
  - axe finds nothing;
  - the database keeps its version, stores, and every record.
- Real V5.10 on a v6.1 database: it shows "Storage error: The requested version (3) is less than the existing version (4)." It changes nothing, and v6.1 opens the same records afterwards.
- Restore:
  - a newer backup is refused before the password;
  - a truncated file gets a plain message;
  - the refusal is on screen as a warning;
  - the review names the backup's app and database version and lists records for each area;
  - cancelling changes nothing;
  - the safety copy is a password-protected backup of the device;
  - the device then holds exactly the backup.
- Two tabs: a journal entry and a habit saved in one tab appear in the other.
- Finance with a long history: the first 100 transactions are shown, Show more reveals the rest, and search reaches and opens older rows.
- Layouts at 390×844, 844×390, 820×1180, and 1440×900:
  - no sideways scrolling;
  - no `null`, `undefined`, or `NaN` text;
  - all 10 dashboard links open their own screen;
  - search without diacritics finds Romanian text, and Enter opens the first result;
  - no console errors.
- axe-core in Light and Dark, at phone and desktop width:
  - Dashboard, Progress Journal, Consistency, Milestones, Reality Check, Settings, and the habit form show no serious or critical issues;
  - forms open with the first field focused.

### Load (`perf-v61.cjs`)

Seeded: 6,408 operations, 6,007 ledger rows, 401 savings allocations, 3,000 journal entries, 100 habits, 10,000 completions, and 500 milestones. Each screen is timed after the app has settled, with a 2 s limit.

| | V6.0 code, same data | v6.1, last run | v6.1, run before |
| --- | --- | --- | --- |
| Finance | 7.1 s | 1.2 s | 1.4 s |
| Dashboard | 3.9 s | 1.5 s | 3.5 s |
| Progress Journal | 3.4 s | 1.2 s | 1.0 s |
| Life Timeline | 2.3 s | 1.0 s | 1.0 s |
| Milestones | — | 2.3 s | 1.1 s |
| Consistency | — | 1.5 s | 2.3 s |
| Reality Check | — | 1.7 s | 2.3 s |
| Searches | 1.5–3.0 s | 0.8–1.0 s | 1.3–1.6 s |
| Cold start to Dashboard | — | 1.1 s | 1.5 s |

The two v6.1 runs used the same code and data. Timings on this shared VM vary by up to 2× between runs, and the load average stayed around 3.4 on 4 cores with no other test running. Each run had one to three screens just over 2 s, and the slow screens changed between runs. Backup of the full set: 6.3 MB; building it took 0.8–1.0 s, encrypting 0.7–0.9 s, and decrypting and validating 1.2–1.6 s. The 2 s limit was kept rather than raised.

`perf.cjs` (V6.0 load set), two runs each on the same VM: V6.0 code 0.27–1.75 s and v6.1 0.28–1.23 s per screen. Both were under 2 s, with no regression. v6.1 finds 12 search results where V6.0 found 4, because accented and unaccented spellings now match.

### Fixed in the test runs themselves

The V6.0 report recorded 161/161 in four zones. Running the unchanged V6.0 code here three times crashed the suite twice with "Another My Assistant tab is still using the older database". The browser reports a "blocked" open even for connections that are already closing. v6.1 waits 5 s before reporting a block, and four full runs after the change, and every run since, were clean.

## v6.0 Personal OS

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
