# Test Results

Date: 2026-12-27  
Environment: `http://127.0.0.1:8765/` in the Cursor browser  
Branch: `feature/omega-os`  
Starting commit: `669fb706a724b5248f8ae195b4b205693f7d0848`  
Database: isolated Cursor-browser IndexedDB, version 3

Only tests that were actually executed are listed as passed or failed.

## Responsive layout

Dashboard screenshots were captured at every required viewport. Each major module was then opened at every required viewport. Horizontal overflow was measured with `document.documentElement.scrollWidth` against the viewport width.

Modules: Dashboard, Finance, Health, Goal Center, Shopping, Reminders, Planning, Weekly Review, Activity Calendar, Timeline & Journal, Settings.

| Viewport | Result | Evidence |
| --- | --- | --- |
| 320 × 720 | Passed | All 11 modules: no overflow. Dashboard screenshot captured. Header controls stayed inside 320px. |
| 360 × 800 | Passed | All 11 modules: no overflow. Dashboard screenshot captured. |
| 390 × 844 | Passed | All 11 modules: no overflow. Add item Save stayed visible (`bottom` 819 of 844). |
| 430 × 932 | Passed | All 11 modules: no overflow. Dashboard screenshot captured. |
| 768 × 1024 | Passed | All 11 modules: no overflow. Desktop sidebar displayed. |
| 1024 × 768 | Passed | All 11 modules: no overflow. |
| 1280 × 800 | Passed | All 11 modules: no overflow. Checkout Save stayed visible while fields scrolled. |
| 1440 × 900 | Passed | All 11 modules: no overflow. |
| 1920 × 1080 | Passed | All 11 modules: no overflow. |

Skip-to-content is visually hidden until focused, so it can report as off-screen. That is expected.

## Functional and integration

| Test | Result | Evidence |
| --- | --- | --- |
| Search create shopping list | Passed | Form opened. Empty save showed `Enter a list name.` Saved `V51 Test List` and opened Shopping with that list selected. |
| Add shopping item | Passed | `V51 Milk` stored on the isolated list. |
| RON checkout | Passed | Seven items at `1.50` created one RON expense of `1050` minor units. EUR balance stayed `0`. History showed `2026-12-27: 10.50 lei`. |
| Dashboard after checkout | Passed | Dashboard showed `RON: -10.50 lei` and `Expenses · RON 10.50 lei`. |
| Goal Center save | Passed | `V51 Goal` appeared without `location.reload()`. Navigation type stayed `reload` from the earlier page load; in-page load counter stayed `1`. |
| Daily plan | Passed | Planning showed `1 reminder needs attention · 1 task for today · 1 goal deadline this week`. |
| Notifications | Passed | Centre listed task, goal, reminder, and Sunday review notices. Badge count was 4. |
| Settings V5.1 | Passed | Version text, proxy URL, Test connection, Clear saved key, task and weekly-review toggles present. |

## AI

| Test | Result | Evidence |
| --- | --- | --- |
| Provider readiness | Passed | `providerReady` false, mode `unavailable` |
| Test connection | Passed | Settings status: `AI provider is not configured.` |
| Unavailable prompt | Passed | Assistant stored the user prompt and replied `AI provider is not configured. Open Settings to add an endpoint, or use Search for local commands.` |
| Tool validation | Passed | `tasks.create` with `{}` threw `title is required.` |
| Sensitive confirmation | Passed | `finance.record_expense` without confirmation returned `CONFIRM` |
| Retrieval | Passed | Query `V51 Task expenses` returned the isolated task, reminder, goal, shopping items, and `RON this month: ... expenses 10.50 lei` |
| Real provider call | Not executed | No endpoint, model, or key was configured. No fake provider response was used. |

## Database, backup, restore

| Test | Result | Evidence |
| --- | --- | --- |
| Isolated writes | Passed | Test account, list, items, checkout, goal, task, and reminder were created in the Cursor browser only |
| Invalid backup | Passed | `Backup rejected: unsupported file or version.` |
| Restore | Passed | After adding `acct-temp`, restore returned accounts to `acct-keep` and `acct-v51-ron` and kept weight `81 kg` |
| Failed restore rollback | Passed | Restore with an account missing `id` threw and left the same two accounts |
| Baseline restore | Passed | After testing, isolated DB was restored to Keep EUR, weight 81 kg, default shopping list, no leftover V51 tasks/items/checkouts |

Reload persistence was confirmed by reopening Shopping and Dashboard after writes. The user's Brave/GitHub Pages database was not used.

## Accessibility and reliability

- Overlay close buttons, form labels, and dialog titles were present in snapshots
- Empty shopping-list save marked the field invalid and kept the form open
- Duplicate checkout protection remains in the shopping service; a second checkout was not re-run after items were linked
- Assistant Retry appeared after the unavailable error
- Keyboard Escape closed overlays during testing

## Defects found and handled

- Retrieval originally required the full query string. Token matching was added and retested.
- Daily plan said `1 reminder need attention`. Copy was corrected and retested.
- RON KPI values could wrap `lei` onto a second line. `white-space: nowrap` was added to `.kpi-value`.

## Not executed

- Real AI provider request
- Browser notification permission prompt
- Native Android install
- User Brave profile / GitHub Pages origin
