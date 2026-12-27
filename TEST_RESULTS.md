# Test Results

Date: 2026-12-27  
Build: V5.3  
Environment: isolated Cursor browser at `http://127.0.0.1:8765/`  
Owner Brave / GitHub Pages data was not opened.

## Unit checks (`tests.html`)

All 23 checks passed, including:

- `12.50`, `12,50`, `1.000,50`, `12,345`
- EUR formatting and historical RON formatting
- Income, expenses, debt repayments, adjustments, savings allocations, and net cash flow
- Debt principal from opening entries
- No assistant command remains

## AI removal

- Application started without AI modules
- No `#ai-bubble` remained
- Settings had no provider, endpoint, model, or API key controls
- Version label `v5.3 EUR`

## Floating Search

- Icon present on Dashboard, Finance, Health, Goals, Planning, Calendar, Journal, Shopping, Reminders, Weekly Review, and Settings
- Idle opacity `0.3`
- First tap armed the icon at opacity `1` and did not open Search
- Second tap at 1 second opened Search and focused the input
- Second tap at 2.4 seconds opened Search and focused the input
- With no second tap, the icon returned to idle after 2.5 seconds
- A tap after timeout armed the icon again and did not open Search
- Escape closed Search
- Outside click closed Search
- Close restored idle opacity
- Next opening required two taps again
- Only one Search popup opened
- Finance navigation was blocked while Search was open
- Header Search and Ctrl/Cmd+K still opened Search directly

## Record Search

Isolated `V53 Probe` records were found and opened for:

- Transaction, account, savings goal, budget, debt, repayment
- Task, routine, reminder, journal, personal goal
- Shopping list, shopping item
- Weight, food, meal, workout

A nonsense query returned no records.

## Viewports

- 320, 360, 390, 430, 768, 1366, 1440, 1920: Search icon on screen, no horizontal overflow
- 320: Search popup stayed on screen and focused the input
- 320: after scrolling to the bottom, the last control was clear of the floating icon

## Data safety

Isolated baseline restored after tests:

- Account: Keep EUR, no ledger rows, balance €0.00
- Weight: 81 kg on 2026-12-27
- Default shopping list preserved
- `legacy-keep` meta preserved
- No V53 Probe records remained
