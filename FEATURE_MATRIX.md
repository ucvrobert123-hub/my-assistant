# Feature Matrix

Status values: NOT STARTED, IN PROGRESS, IMPLEMENTED, TESTED, VERIFIED, BLOCKED.

| Feature | Status | Notes |
| --- | --- | --- |
| V4 finance, health, goals, calendar, journal, review | TESTED | Existing account and 81 kg weight survived validation and restore |
| English interface | IMPLEMENTED | Romanian remains only in emergency-fund name matching |
| Obsidian shell | TESTED | Search, quick add, notifications, and assistant button exercised |
| Reminders | TESTED | Create, edit, complete, recurrence, delete, reload |
| Planning and routines | TESTED | Planning opened; isolated task write succeeded |
| Multi-list shopping | TESTED | Lists, items, purchase, checkout confirmation, duplicate block |
| Notification centre | TESTED | History, unread count, mark all read |
| Browser notifications | IMPLEMENTED | Permission requested only from Settings; not requested in this pass |
| Background push | NOT STARTED | No push server exists |
| Command search | TESTED | Search returned the edited reminder |
| Quick add | TESTED | Quick add menu opened with the existing actions |
| Event bus | IMPLEMENTED | In-memory, duplicate-id guard |
| Rules engine | TESTED | Reminder notification generated from a due reminder |
| Weekly review 10 slides | TESTED | Weekly Review opened without storage errors |
| Assistant provider layer | TESTED | Unavailable until configured; no simulated replies |
| Real model connection | BLOCKED | Requires user endpoint; none configured |
| Assistant tool confirmation | TESTED | Sensitive expense without confirmation returned `CONFIRM` |
| Backup and restore | TESTED | Version 3 and version 1 accepted; corrupt files rejected |
| Responsive layout | TESTED | Nine required viewports, 11 modules, no horizontal overflow |
| Full OMEGA acceptance | TESTED | Daily-use validation completed on `feature/omega-os` |
