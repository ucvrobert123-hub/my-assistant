# Feature Matrix

Status values: NOT STARTED, IN PROGRESS, IMPLEMENTED, TESTED, VERIFIED, BLOCKED.

| Feature | Status | Notes |
| --- | --- | --- |
| V4/V5 finance, health, goals, calendar, journal, review | TESTED | Isolated Keep EUR account and 81 kg weight survived V5.1 restore |
| English interface | IMPLEMENTED | New financial activity uses EUR. Historical RON values format as lei only when displayed. |
| Paper & Ink shell | TESTED | Search, quick add, notifications, and global floating Search |
| Sticky form Save | TESTED | Long checkout form at 1280×800 and Add item at 390×844 kept Save visible |
| Goal Center in-place refresh | TESTED | Saving `V51 Goal` updated the page without a reload |
| Reminders | TESTED | Isolated due reminder appeared in Planning and Notifications |
| Daily planning | TESTED | Plan listed the isolated reminder, task, and goal deadline |
| Multi-list shopping | TESTED | V5.2 EUR checkout of €3.50 reversed the balance, item, and purchase history |
| Notification centre | TESTED | Task, goal, reminder, and Sunday review notices appeared |
| Browser notifications | IMPLEMENTED | Permission requested only from Settings; not requested in this pass |
| Background push | NOT STARTED | No push server exists |
| Command search | TESTED | Global Search finds stored records and opens the matching edit screen |
| Quick add | TESTED | Expense and Income list only active EUR accounts |
| Owner profile | TESTED | Robert is created once if missing and shown in the header |
| Event bus | TESTED | V5.2 live views refresh after writes and remove listeners on navigation |
| Rules engine | TESTED | Task due, goal deadline, reminder due, and Sunday review notices generated |
| Weekly review | TESTED | V5.2 uses the same EUR income, expense, repayment, and cash-flow figures as Finance |
| AI assistant | REMOVED | V5.3 removed the assistant, provider settings, and proxy |
| Backup and restore | TESTED | Invalid file rejected; restore recovered checkout state; failed restore rolled back; v5.6 exports are password protected |
| Responsive layout | TESTED | Nine required viewports, 11 modules, no horizontal overflow |
| Appearance | TESTED | Light, Dark, or System; stored on this device |
| PWA cache | IMPLEMENTED | Cache name `my-assistant-v5.10`; network-first |
| Available EUR | TESTED | Finance shows unallocated EUR after savings allocations |
| Native Android package | NOT STARTED | No APK or Play package was built |
