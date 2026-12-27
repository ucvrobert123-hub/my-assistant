# Feature Matrix

Status values: NOT STARTED, IN PROGRESS, IMPLEMENTED, TESTED, VERIFIED, BLOCKED.

| Feature | Status | Notes |
| --- | --- | --- |
| V4/V5 finance, health, goals, calendar, journal, review | TESTED | Isolated Keep EUR account and 81 kg weight survived V5.1 restore |
| English interface | IMPLEMENTED | Romanian remains only in emergency-fund name matching and RON `lei` formatting |
| Obsidian shell | TESTED | Search, quick add, notifications, and assistant button exercised |
| Sticky form Save | TESTED | Long checkout form at 1280×800 and Add item at 390×844 kept Save visible |
| Goal Center in-place refresh | TESTED | Saving `V51 Goal` updated the page without a reload |
| Reminders | TESTED | Isolated due reminder appeared in Planning and Notifications |
| Daily planning | TESTED | Plan listed the isolated reminder, task, and goal deadline |
| Multi-list shopping | TESTED | Named list form, items, RON checkout, purchase history `10.50 lei` |
| Notification centre | TESTED | Task, goal, reminder, and Sunday review notices appeared |
| Browser notifications | IMPLEMENTED | Permission requested only from Settings; not requested in this pass |
| Background push | NOT STARTED | No push server exists |
| Command search | TESTED | Create shopping list opened a named form and rejected an empty name |
| Quick add | IMPLEMENTED | Existing actions remain; list create uses the named form |
| Event bus | TESTED | Checkout updated Dashboard RON expenses to `10.50 lei` |
| Rules engine | TESTED | Task due, goal deadline, reminder due, and Sunday review notices generated |
| Weekly review | TESTED | Review opened; comparison now includes RON as well as EUR |
| Assistant provider layer | TESTED | Unavailable until configured; prompt returned the unavailable message |
| Real model connection | BLOCKED | Requires user endpoint; none configured |
| Assistant tool validation | TESTED | Missing task title rejected; unconfirmed expense returned `CONFIRM` |
| Query-aware retrieval | TESTED | Query `V51 Task expenses` returned matching local records and RON month expenses |
| Optional AI proxy | IMPLEMENTED | `tools/ai-proxy.ps1` exists; not started because no provider key was supplied |
| Backup and restore | TESTED | Invalid file rejected; restore recovered checkout state; failed restore rolled back |
| Responsive layout | TESTED | Nine required viewports, 11 modules, no horizontal overflow |
| PWA cache | TESTED | Active cache `my-assistant-v5.1` |
| Native Android package | NOT STARTED | No APK or Play package was built |
