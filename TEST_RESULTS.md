# Test Results

Date: 2026-12-27  
Environment: `http://127.0.0.1:8765/` in the Cursor browser  
Branch: `feature/omega-os`  
Database: isolated Cursor-browser IndexedDB, version 3

Only tests that were actually executed are listed as passed or failed.

## Responsive layout

Each major module was opened at every required viewport. Horizontal overflow was measured with `document.documentElement.scrollWidth` against `clientWidth`.

Modules: Dashboard, Finance, Health, Goal Center, Shopping, Reminders, Planning, Weekly Review, Activity Calendar, Timeline & Journal, Settings.

| Viewport | Result | Evidence |
| --- | --- | --- |
| 320 × 720 | Passed | All 11 modules: no overflow. Settings checkboxes are 13×13, but their labels provide a larger hit area. |
| 360 × 800 | Passed | All 11 modules: no overflow |
| 390 × 844 | Passed | All 11 modules: no overflow. Assistant button sat above the bottom navigation. |
| 430 × 932 | Passed | All 11 modules: no overflow |
| 768 × 1024 | Passed | All 11 modules: no overflow. Desktop sidebar displayed. |
| 1024 × 768 | Passed | All 11 modules: no overflow |
| 1280 × 800 | Passed | All 11 modules: no overflow |
| 1440 × 900 | Passed | All 11 modules: no overflow |
| 1920 × 1080 | Passed | All 11 modules: no overflow |

Additional layout checks:

- Reminder form Save can sit below the first view of a long dialog at 1280 × 800. The dialog scrolls, and Save became fully visible after scrolling.
- Visual screenshot capture was not used. Layout was checked by accessibility snapshot and overflow measurements.

## Backup and restore

| Test | Result | Evidence |
| --- | --- | --- |
| Export current version 3 data | Passed | Backup used `app: my-assistant`, `format: 1`, `dbVersion: 3`, and a SHA-256 checksum |
| Accept valid version 3 backup | Passed | Validation returned all 24 stores |
| Accept valid version 1 backup | Passed | Missing extra stores were filled with `[]` |
| Reject bad checksum | Passed | Validation threw |
| Reject wrong app name | Passed | Validation threw |
| Reject null file | Passed | Validation threw |
| Reject malformed conversations record | Passed | Record without `id` was rejected after checksum recomputation |
| Reject non-JSON text | Passed | `JSON.parse` failed on `{not json` |
| Restore version 3 after inserting a marker reminder | Passed | Marker disappeared; `acct-keep`, weight `81`, `legacy-keep`, and `list:default` returned |
| Restore version 1 over a marker reminder | Passed | Marker disappeared; original account and weight remained |
| Failed restore of a record missing `id` | Passed | Restore aborted; account and 81 kg weight remained |
| No duplicate accounts after restore | Passed | Account list remained `["acct-keep"]` |

## Reminders and notifications

| Test | Result | Evidence |
| --- | --- | --- |
| Create reminder | Passed | UI created `V5VAL UI reminder` |
| Edit reminder | Passed | UI edit saved `V5VAL UI reminder edited`; `createdAt` was preserved |
| Delete reminder | Passed | Isolated reminder `v5val-rem` was removed |
| Overdue state | Passed | Date `2026-12-20` reported `overdue` |
| Due/today state | Passed | Same-day reminder reported a due, today, or overdue state |
| Daily recurrence | Passed | Completing a daily reminder advanced the date from `2026-12-27` to `2026-12-28` and left it open |
| One-time completion | Passed | Completing a one-time reminder set `completed: true` |
| Notification generation | Passed | Rules created a reminder notification |
| Notification history | Passed | Overlay listed `Reminder: V5VAL UI reminder edited` |
| Mark all read | Passed | Unread count became `0`; badge hid |
| Persistence after reload | Passed | Edited reminder remained on Dashboard after reload |
| Calendar / planning interaction | Passed | Calendar and Planning opened without storage errors while reminder records existed |

Browser notification permission was not requested. Closed-app delivery was not tested and is not guaranteed.

## Shopping

| Test | Result | Evidence |
| --- | --- | --- |
| Multiple lists | Passed | UI created `V5VAL UI list` and `V5VAL UI list 2` |
| Switch to a newly created list | Passed | After the repair, Shopping selected `V5VAL UI list 2` |
| Create item with quantity and category | Passed | `V5VAL UI bread`, quantity `1`, category `Bakery` |
| Edit item | Passed | Isolated item quantity changed from `2` to `3` |
| Mark purchased | Passed | Bought checkbox enabled Finance recording |
| Checkout confirmation | Passed | Confirm dialog appeared before the expense was written |
| Price calculation | Passed | Checkout total `240` minor units for `2.40` EUR |
| Finance integration | Passed | One expense was created; Dashboard showed `-€2.40` and `€2.40` expenses |
| Duplicate checkout blocked | Passed | Second checkout of an already linked item failed; no second expense was written |
| Persistence after reload | Passed | Checkout, expense, and purchased item remained after reload |

## Database and financial integrity

| Test | Result | Evidence |
| --- | --- | --- |
| Existing account preserved | Passed | `acct-keep` / Keep EUR remained |
| Existing weight preserved | Passed | `81 kg` on `2026-12-27` remained |
| Legacy meta preserved | Passed | `legacy-keep` remained |
| Income | Passed | Isolated income of `5.00` posted |
| Transfer | Passed | Keep EUR ended at `300` minor units; second account ended at `1200`; transfer was not counted as expense |
| Budget create and duplicate rejection | Passed | Second budget for the same month/category/currency was rejected |
| RON debt opening currency | Passed | After the repair, the opening debt entry stored `RON` |
| Savings allocation | Passed | Goal total became `300` minor units after allocating `3.00` |
| Temporary weight and nutrition writes | Passed | Temporary `80.5 kg` and a meal log were written, then removed by restore |
| Personal goal and task writes | Passed | Isolated goal and task records were created |
| Restore after those writes | Passed | Original empty finance history, account, and 81 kg weight returned |

## Assistant

| Test | Result | Evidence |
| --- | --- | --- |
| Unavailable state | Passed | Panel title `Assistant unavailable`; no invented reply |
| Unconfigured provider | Passed | `completeChat` threw `PROVIDER_UNAVAILABLE` |
| Sensitive expense without confirmation | Passed | Tool returned `CONFIRM` |
| Empty weight rejected | Passed | Tool rejected a missing weight |
| Empty API key does not wipe a saved key | Passed | After saving a test key, a later save with an empty key left the test key in place |
| Test key removed afterwards | Passed | Restore removed the temporary `ai:secret` record |

No real model endpoint was configured. No provider reply was simulated.

## Daily-use regression

| Test | Result | Evidence |
| --- | --- | --- |
| All major modules open | Passed | Each route rendered its title and no storage error |
| Search finds a reminder | Passed | Query `V5VAL UI reminder` returned the edited reminder |
| Quick add opens | Passed | Expense, Income, Weight, Meal, Workout, Goal, Reminder, Shopping list, Journal, Task were listed |
| Existing records survive reload | Passed | After restore, Dashboard showed weight `81 kg` and EUR `€0.00` |
| Service worker cache | Passed | Active cache was `my-assistant-v5.0.1`; `index.html` and `src/main.js` were cached |
| Unsafe DOM APIs | Passed | No `innerHTML`, `eval`, or `document.write` in `src` |
| Failed module loads | Passed | No failed `/src/` resource entries were recorded |

## Cleanup

Isolated `V5VAL` records were removed by restoring the pre-test backup. After restore, Dashboard showed no due reminders, no shopping remainder, EUR `€0.00`, and the original 81 kg weight.

## Not executed

- Real AI provider replies
- Browser notification permission prompt
- Closed-app or background push delivery
- Full offline use with the local server stopped
- Native Android packaging
