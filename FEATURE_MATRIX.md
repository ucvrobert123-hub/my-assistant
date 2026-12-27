# Feature Matrix

Status values: NOT STARTED, IN PROGRESS, IMPLEMENTED, TESTED, VERIFIED, BLOCKED.

| Feature | Status | Notes |
| --- | --- | --- |
| V4/V5 finance, health, goals, calendar, journal, review | TESTED | Isolated Keep EUR account and 81 kg weight survived V5.1 restore |
| English interface | IMPLEMENTED | New financial activity uses EUR. Historical RON values format as lei only when displayed. |
| Obsidian shell | TESTED | Search, quick add, notifications, and assistant button exercised |
| Sticky form Save | TESTED | Long checkout form at 1280×800 and Add item at 390×844 kept Save visible |
| Goal Center in-place refresh | TESTED | Saving `V51 Goal` updated the page without a reload |
| Reminders | TESTED | Isolated due reminder appeared in Planning and Notifications |
| Daily planning | TESTED | Plan listed the isolated reminder, task, and goal deadline |
| Multi-list shopping | TESTED | V5.2 EUR checkout of €3.50 reversed the balance, item, and purchase history |
| Notification centre | TESTED | Task, goal, reminder, and Sunday review notices appeared |
| Browser notifications | IMPLEMENTED | Permission requested only from Settings; not requested in this pass |
| Background push | NOT STARTED | No push server exists |
| Command search | TESTED | Create shopping list opened a named form and rejected an empty name |
| Quick add | IMPLEMENTED | Existing actions remain; list create uses the named form |
| Event bus | TESTED | V5.2 live views refresh after writes and remove listeners on navigation |
| Rules engine | TESTED | Task due, goal deadline, reminder due, and Sunday review notices generated |
| Weekly review | TESTED | V5.2 uses the same EUR income, expense, repayment, and cash-flow figures as Finance |
| Assistant provider layer | TESTED | Unavailable until configured; prompt returned the unavailable message |
| Real model connection | BLOCKED | Requires user endpoint; none configured |
| Assistant tool validation | TESTED | Missing task title rejected; unconfirmed expense returned `CONFIRM` |
| Query-aware retrieval | TESTED | Financial retrieval uses EUR metrics |
| Optional AI proxy | IMPLEMENTED | `tools/ai-proxy.ps1` exists; not started because no provider key was supplied |
| Backup and restore | TESTED | Invalid file rejected; restore recovered checkout state; failed restore rolled back |
| Responsive layout | TESTED | Nine required viewports, 11 modules, no horizontal overflow |
| PWA cache | IMPLEMENTED | Cache name `my-assistant-v5.2`; network-first |
| Native Android package | NOT STARTED | No APK or Play package was built |
