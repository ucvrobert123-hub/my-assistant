# Known Issues

## External dependency

- Browser notifications depend on permission and browser support. Closed-app delivery is not guaranteed.
- Background push is unavailable without a push server.

## Remaining

- Historical RON records, if present in an older database, are preserved and shown with their original currency. They are not converted. New writes use EUR only.
- Existing RON debts created before the V5.0 repair may still have opening entries stored with currency `EUR`. Those original records are left unchanged.
- Older backup files exported before v5.6 remain unencrypted. New exports ask for a password.
- Native Android packaging has not been built or tested.
- Historical assistant conversations, if present, remain in the unused `conversations` store until a backup restore or a later deliberate cleanup.

## Personal OS (v6.0)

- Habit reminders are in-app notices. They appear while the app is open or when it is next opened, not as background push.
- Journal images are stored inside IndexedDB and inside backups. Many photos make backups larger.
- Statistics are recomputed on each render. A load test with 3,000 entries, about 5,200 completions, and 150 milestones stayed under 300 ms per screen.
- After the version 4 upgrade, V5.10 code cannot open the database, and V5.10 cannot restore v6.0 backups. Older backups restore in v6.0.
- Reality Check shows comparisons only once records cover two complete periods of the same length.
- The interface fonts are still loaded from Google Fonts, as in V5.10. All records stay on the device.

## Resolved in v6.0

- Life Timeline grouped events by UTC date, which could place late-evening events on the next day
- Quota habits that started this week showed "0 of 0 expected sessions" until the week ended

## Resolved in V5.10

- Finance labelled the full account balance as Available EUR even after money was allocated to savings goals
- Finance savings rings showed progress above 100% while Dashboard capped the same goal at 100%

## Resolved in V5.9

- Quick Add Expense and Income listed archived or historical accounts
- Transaction correction reversed the original entry before the replacement was saved
- The app had no automatic personal owner profile for Robert

## Resolved in V5.8

- Shared controls used mixed touch sizes, hardcoded status colours, and abrupt theme changes
- Search overlay and toasts sat inconsistently on mobile and desktop

## Resolved in V5.7

- Header Search stayed beside Add and Alerts after the floating Search control
- Health used slideshow presentations
- Dated planning items notified only on the due day
- Dashboard led with income and debts instead of daily goals, food, and spending

## Resolved in V5.6

- Dashboard first screen was crowded with secondary cards
- Finance used treasury wording and kept Goals, Debts, and Reports closed
- Wrong income or expense entries could only be reversed
- New backups were plaintext JSON
- Phone navigation hid Shopping, Reminders, and Journal behind More, and Planning was not on the bottom bar

## Resolved in V5.4

- Dark gold interface replaced with Paper & Ink
- Search results opened a read-only detail instead of the edit screen
- No last-backup stamp after export

## Resolved in V5.3

- AI assistant, provider settings, proxy, and floating AI button removed
- Global two-tap floating Search control added

## Resolved in V5.2

- Finance Goals, Budgets, Debts, and Reports rendering as `[object HTML…]`
- Debt slides showing principal and paid-to-date as zero
- Silent duplicate financial writes
- Journal period picker missing
- Shopping delete without confirmation
- Checkout reversal leaving purchase history unmarked
- Shopping list selection resetting after reload
- Completed tasks that could not be reopened
- Tasks and routines that could not be edited or deleted
- Personal goals accepting invalid dates
- Timeline omitting personal goals
- Search and Quick Add actions that only navigated
- Mark all read leaving the open notification panel stale
- Health embedding a second Shopping interface
- Dashboard mixing income, expenses, debt repayments, and adjustments into one unexplained figure
- Active RON selectors in new financial workflows
