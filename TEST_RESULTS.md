# Test Results

Date: 2026-12-27  
Build: V5.4  
Environment: isolated Cursor browser at `http://127.0.0.1:8765/`  
Owner Brave / GitHub Pages data was not opened.

## Unit checks (`tests.html`)

All 23 checks passed, including:

- `12.50`, `12,50`, `1.000,50`, `12,345`
- EUR formatting and historical RON formatting
- Income, expenses, debt repayments, adjustments, savings allocations, and net cash flow
- Debt principal from opening entries
- No assistant command remains

## Paper & Ink

- Body background `rgb(243, 239, 230)` and text `rgb(28, 25, 21)`
- Primary buttons use mineral green
- Version label `v5.4 EUR`
- Dashboard, Finance, Health, Goals, Planning, Calendar, Journal, Shopping, Reminders, Weekly Review, and Settings rendered without horizontal overflow at 390×844
- Isolated records stayed `acct-keep` / Keep EUR, empty ledger, `legacy-keep`, `weight:2026-12-27` 81 kg, `list:default`, and unread weekly-review notification

## Backup and Search

- Dashboard and Settings showed “No backup recorded on this device yet.”
- Header Search opened and found Keep EUR
- Opening Keep EUR showed the Edit account form with the name filled
- Opening the weight record switched Health to Profile and showed Edit weight with 81 kg and 2026-12-27
- Floating Search: first tap armed, second tap opened Search and focused the input
- Edit forms were closed without saving

## Update banner

- Banner text: “A new version is ready. Tap to update.”
