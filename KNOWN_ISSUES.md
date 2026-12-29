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

## v7.2

- The app asks the browser to download the backup file. Chrome on a phone usually places that download in Downloads. The app cannot choose the folder, and it cannot save a file while the phone is locked or the browser is closed.
- A local IndexedDB backup disappears if the browser clears site data. The downloaded file does not.
- Closed-app Android notifications are not guaranteed. They need Web Push and a server. GitHub Pages cannot send push messages, and no push server was added.
- On the due date, the first task or reminder notice is created at 08:00 local time. Opening the app earlier does not create that day's due notice yet.
- `THROTTLE=4 node tests/e2e/perf-stress.cjs` exceeded the unchanged 2 s limit on this VM for both v7.0 and v7.2. v7.2 was not published.
- No Android phone was available. Chrome notification behaviour on a locked phone, an installed PWA, and after reboot was not tested on a device.

## v7.1

- Database version stays 4. v7.0 can still open a database that already holds v7.1 plan, event, and measurement rows. Those rows are ignored by v7.0 screens.
- A weekly planned amount counts once for each Monday in the month. A monthly amount counts once.
- Local backups are kept only in this browser. If the browser clears site data, the local copies disappear with the records. A downloaded password-protected file is still required.
- Automatic local backup runs only while the app is open, and only after the password was entered in this session. The password is not saved.
- Older local copies are removed only when you confirm "Keep only the newest 10".
- Browser notifications can be shown through the service worker while the app or worker is alive. A closed phone app is not woken. There is no push server and no home-screen widget.
- Progress photos stay in the Journal. A separate photo store was not added.
- Version literals in `tests-v61.html` and `tests/e2e/v61-browser.cjs` were updated from 7.0 to 7.1. No check was removed or relaxed.

## v7.0

- A monthly repeating task due on the 29th, 30th or 31st moves to the last day of a shorter month and then keeps that day: 31 January, 28 February, 28 March. Edit the date to put it back.
- Device preferences (start screen, Today section order and visibility, recent searches, appearance) are stored in this browser only. Backups do not include them, so a restore on another device starts with the defaults.
- The month-end estimate on Money is this month's daily average spending multiplied by the days in the month. It does not know about bills that have not happened yet, and it says so.
- Quick capture uses fixed English rules. Romanian day words ("mâine", "luni") are not recognised; the type and date can be changed in the preview before saving.
- On phones, the More tab is highlighted for every screen it contains, but it is not marked as the current page for screen readers, because More itself is a separate screen.
- With Chrome slowed 4x and 100 habits with 10,000 completions, Habits is the slowest screen: 1.3–1.8 s across runs, under the 2 s limit but closest to it. Decrypting and checking a 6.3 MB backup takes 2–4 s under the same slowdown (about 1.2 s without it).
- The floating Search button floats over content while scrolling, as since V5.
- Four test literals that pinned the version string were updated from 6.1 to 7.0 (`tests-v61.html` line 75; `tests/e2e/v61-browser.cjs` lines 166, 267 and 290). No check was removed or relaxed.
- The Windows local clone and the Desktop copy (`C:\Users\Fasswhole\…`) could not be reached from the cloud environment and were not synced. Pull `main` to update them.

## Resolved in v7.0

- With large histories under a slow CPU, Today, Habits and Money took over 1 s and the background alert check up to 0.6 s; on a busy machine some screens went over 2 s. The causes were `Date` parsing in day arithmetic, a full ledger scan per account on Money, and a rules engine that re-read every store after every write. All three were fixed (see `ARCHITECTURE.md`).
- After every write, the rules engine read every store again. It now runs one check at a time and reads only what the enabled rules need.
- On desktop windows about 800 px tall, the sidebar scrolled with the page. It is now fixed in place and scrolls on its own.

## v6.1

- V5.10 and older releases have no newer-database guard. They cannot be changed now. Opened on a version 4 database, V5.10 shows "Storage error: The requested version (3) is less than the existing version (4)." instead of an explanation. It changes nothing; this was checked with the real V5.10 code. v6.1 and later refuse newer databases and backups with a plain message.
- Changing a habit's frequency recalculates its whole history with the new frequency.
- After every write, the rules engine still reads every store again. This is fine at the tested sizes, but it is the next thing to cache if very large histories feel slow.
- On a shared 4-core test VM, with 6,408 operations, 3,000 entries, 10,000 completions, and 500 milestones, screens took 0.3–2.3 s, and one to three screens per run went just over 2 s. Milestones with 500 cards is the heaviest screen. See `TEST_RESULTS.md`.
- On desktop windows about 800 px tall, the sidebar scrolls with the page. This is the existing layout. (Resolved in v7.0.)
- The Windows local clone and the Desktop copy (`C:\Users\Fasswhole\…`) could not be reached from the cloud environment and were not synced. Pull `main` to update them.

## Resolved in v6.1

- V6.0 showed the raw IndexedDB error on a newer database. It checked a backup's version only after the password and decryption, and only by database version. v6.1 shows a block screen, refuses newer backups before the password, and also checks the data-format record.
- Restore replaced records without showing what would be lost. It now shows a per-area review and downloads a safety copy first.
- A tab kept showing old data after another tab changed it.
- Search needed exact diacritics and word order ("intalnire banca" did not find "Întâlnire la bancă").
- Editing a journal entry could reset its date.
- A habit's start date could be moved after its recorded completions.
- A completed numeric milestone changed when its linked source changed later. Completing with a date before the start date failed.
- Reality Check compared a partial month with a full month, and dated habit periods from before the habit started.
- Life Timeline took about 2 s to build with 6,000 ledger rows, and Finance took about 7 s to draw 6,400 transactions.
- The Personal OS suite crashed intermittently on "blocked" database opens; this also affected V6.0.
- Light-theme chart labels and sidebar labels were below AA contrast.

## Personal OS (v6.0)

- Habit reminders are in-app notices. They appear while the app is open or when it is next opened, not as background push.
- Journal images are stored inside IndexedDB and inside backups. Many photos make backups larger.
- Statistics are recomputed on each render. A load test with 3,000 entries, about 5,200 completions, and 150 milestones stayed under 300 ms per screen on the V6.0 test machine. On the v6.1 test VM, the same test took up to 1.9 s for both V6.0 and v6.1.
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
