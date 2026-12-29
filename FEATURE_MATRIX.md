# Feature Matrix

Status values: NOT STARTED, IN PROGRESS, IMPLEMENTED, TESTED, VERIFIED, BLOCKED.

| Feature | Status | Notes |
| --- | --- | --- |
| V4/V5 finance, health, goals, calendar, journal, review | TESTED | Isolated Keep EUR account and 81 kg weight survived V5.1 restore |
| English interface | IMPLEMENTED | New financial activity uses EUR. Historical RON values format as lei only when displayed. |
| Paper & Ink shell | TESTED | Second edition in v7.0: grouped sidebar, five-item phone bar, More hub, a hue per area |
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
| PWA cache | TESTED | Cache name `my-assistant-v7.0`; network-first; every imported module is cached (checked by crawling imports); v7.0 reopens Today, Money and Plan with the network off |
| Available EUR | TESTED | Finance shows unallocated EUR after savings allocations |
| Native Android package | NOT STARTED | No APK or Play package was built |
| Progress Journal | TESTED | Create, edit, delete, filters, insights, links, images; notes from before v6.0 shown and moved on edit |
| Consistency tracker | TESTED | Five frequencies, one completion per day, corrections, undo, pause, archive; statistics checked in four time zones |
| Personal milestones | TESTED | Done-or-not and numeric; savings goal, habit, or weight source chosen explicitly; completion timeline |
| Reality Check | TESTED | Observations with period and source; like-for-like comparisons only; neutral wording |
| Personal OS on Dashboard | TESTED | Habits today, journal this month, active milestones, Reality Check areas, recent achievements |
| Personal OS in Search | TESTED | Two-tap Search finds journal entries, habits, habit notes, milestones and opens their detail |
| Habit reminders | TESTED | In-app notice after the habit's reminder time on scheduled days; toggle in Settings |
| Database version 4 | TESTED | Real V5.10 database upgraded with every record kept; injected failure rolled back to version 3 |
| Backup v6.0 | TESTED | New stores exported and restored; real V5.10 encrypted backup restores with new stores empty |
| Newer database guard (v6.1) | TESTED | Version 5 database blocked in a real browser and left unchanged; newer data format refused; V5.10 lacks the guard but leaves v6.1 data unchanged |
| Restore review (v6.1) | TESTED | Newer, truncated, and foreign files refused; per-area review; cancel changes nothing; safety copy, then exact replace |
| Cross-tab refresh (v6.1) | TESTED | Journal entry and habit saved in one tab appear in the other |
| Search folding (v6.1) | TESTED | Diacritics and word order ignored in Search, journal, finance, and timeline searches |
| Large histories (v6.1) | TESTED | 6,408 operations, 3,000 entries, 10,000 completions, 500 milestones; most screens 1–2 s on a shared VM, some runs just over 2 s |
| Accessibility (v6.1) | TESTED | axe-core: no serious or critical issues on main screens in Light and Dark, phone and desktop |
| Today agenda (v7.0) | TESTED | Needs attention, today, and next seven days; complete in place, move to tomorrow, undo |
| Quick capture (v7.0) | TESTED | One line becomes a task, reminder, expense, income, or journal note by fixed rules; preview shows why; type can be changed before saving |
| Repeating tasks (v7.0) | TESTED | Every day, weekday, week, or month; completing keeps a completed copy and moves the task past today |
| Money insights (v7.0) | TESTED | Month spending, change from last month, categories, budgets, six months, labelled month-end estimate; figures match the ledger |
| Goal task progress (v7.0) | TESTED | Personal goals show linked tasks done, next tasks, and Add task for this goal |
| Weekly review progress slide (v7.0) | TESTED | Habit check-ins, journal entries, milestones and tasks completed this week |
| Keyboard shortcuts (v7.0) | TESTED | `/` and Ctrl K search, `n` quick add, `g` then a letter, `?` help; ignored while typing |
| Personalize (v7.0) | TESTED | Start screen, Today sections shown and their order, recent searches; stored on this device only |
| Life Timeline grouping (v7.0) | TESTED | Grouped by day, week, or month with counts; area names match the navigation |
| V6.0 and V6.1 backup restore (v7.0) | TESTED | Real encrypted V6.0 and V6.1 fixtures restore every record; wrong password changes nothing |
| Financial planning (v7.1) | TESTED | Plans sit on Money. Recorded income and spending stay separate from estimates. Weekly budgets, emergency fund link, debts, over-budget months |
| Fitness progress (v7.1) | TESTED | Health Progress reads existing weight and workouts, compares 30-day windows, and stores extra measurements |
| Personal calendar (v7.1) | TESTED | Events are stored once and shown on Calendar, Today, and Plan. Activity history stays |
| Life Analytics (v7.1) | TESTED | 7-day, 30-day, and 6-month counts from stored records. No personal score |
| Local backup history (v7.1) | TESTED | Separate encrypted store, history, download, restore with the existing review and safety copy. Automatic copies only while the app is open and this session knows the password |
| Phone reminders (v7.1) | IMPLEMENTED | Service worker notification while the app can run, click opens the screen, manifest shortcuts, Today lists today's events. No push server and no Android widget |
| Downloadable backup (v7.2) | TESTED | Password-protected file, integrity check, restore from a chosen file after site data is cleared. The browser chooses the download folder |
| Phone notifications (v7.2) | IMPLEMENTED | Service worker notification, stable tag, Open action when Chrome accepts it, recovery when the app opens again. Closed-app delivery is not guaranteed |
