# Test Results

Date: 2026-12-27  
Environment: `http://127.0.0.1:8765/` in the Cursor browser  
Branch: `feature/omega-os`

## Executed

| Test | Result | Evidence |
| --- | --- | --- |
| Dashboard loads after v5.0 upgrade | Passed | Title Dashboard; version label `v5.0 EUR/RON` |
| Greeting uses local time and en-GB date | Passed | `Good afternoon · Sunday, 27 December 2026` |
| IndexedDB upgrade to version 3 | Passed | Version 3; new stores present |
| Existing weight record preserved | Passed | `81 kg` remained after upgrade and cleanup |
| Existing account preserved | Passed | 1 account remained |
| Create reminder | Passed | `Omega test reminder` saved and listed |
| Reminder persists after reload | Passed | Reminder still listed after reload |
| Create task | Passed | `Omega test task` saved |
| Task persists after reload | Passed | Task still listed after reload |
| Shopping default list and item | Passed | Item `Omega test apples` saved and persisted |
| Timeline includes reminder, task, weight | Passed | Journal showed all three |
| Calendar marks days with records | Passed | 27 December showed `(3)` |
| Dashboard shows due reminder, task, shopping | Passed | Today cards showed the test records |
| Notification centre | Passed | Unread count 1; reminder notification listed |
| Search finds a reminder | Passed | Query returned `Reminder: Omega test reminder` |
| Assistant unavailable state | Passed | Panel titled `Assistant unavailable`; no invented answer |
| Weekly Review 10 slides | Passed | Presentation showed `1 / 10` |
| Finance regression | Passed | Finance loaded with existing account |
| Health regression | Passed | Food diary and Profile weight loaded |
| Goal Center regression | Passed | Empty state and add-goal controls present |
| Settings provider and rules | Passed | Provider not configured; rule toggles present |
| Mobile 390px overflow | Passed | `scrollWidth` 390, no overflow; More nav and assistant button present |
| Mobile 360px overflow | Passed | `scrollWidth` 360, no overflow |
| Desktop ~1280px overflow | Passed | No overflow |
| Test-record cleanup | Passed | Only Omega test records removed; weight and account kept |

## Not executed or not claimed

- Visual screenshot capture failed because the Cursor window was hidden; layout was checked by snapshot and overflow measurements.
- Viewports 430, 768, 1024, 1440, and 1920 were not individually measured in this pass.
- Real AI provider replies were not tested because no endpoint is configured.
- Browser notification permission was not requested.
- Backup export/restore was not re-run in this pass.
- Background push was not tested and is not available.

## Cleanup

Removed only: Omega test reminder, Omega test task, Omega test apples, related notification, assistant test messages, and the matching shopping template. The 81 kg weight record and existing account were left in place.
