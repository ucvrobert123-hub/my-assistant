# Test Results

Date: 2026-12-27  
Build: V5.2 Omega  
Environment: isolated Cursor browser at `http://127.0.0.1:8765/`  
Owner Brave / GitHub Pages data was not opened.

## Unit checks (`tests.html`)

All 22 checks passed, including:

- `12.50`, `12,50`, `1.000,50`, `12,345`
- EUR formatting and historical RON formatting
- Income, expenses, debt repayments, adjustments, savings allocations, and net cash flow
- Debt principal from opening entries

## Isolated finance workflow

Passed on temporary test accounts, then restored:

- Create accounts, income, expense, transfer
- Reject income with an expense category
- Reject transfer amount `abc` with a handled error
- Savings allocation, debt repayment, budget spend
- Duplicate account write is no longer silent
- Debt slides showed Paid to Date `€10.00` and recorded principal `€80.00`

## Other workflows

- Shopping checkout `€3.50` reduced the test balance, then reversal restored the item, balance, and marked purchase history reversed
- Tasks could be completed, reopened, and edited
- Routines could be edited and deleted
- Invalid personal-goal deadline `not-a-date` was rejected
- Timeline included the personal goal
- Backup validation accepted the Keep EUR account with no ledger rows

## Screens

Dashboard, Finance, Health, Goal Center, Shopping, Reminders, Planning, Weekly Review, Calendar, Journal, and Settings loaded without `[object HTML…]` and without active RON labels.

Journal period picker was present. Health tabs were Food, Workouts, and Profile.

## Viewports

- 320px: no horizontal overflow on Dashboard, Finance, Health, Shopping, Journal, Settings, Planning
- 320px: floating assistant button did not cover the last visible control after scrolling to the bottom
- 1366px desktop layout checked after the mobile pass

## Data safety

Isolated baseline restored after tests:

- Account: Keep EUR, no ledger rows, balance €0.00
- Weight: 81 kg on 2026-12-27
- Default shopping list preserved
- No test accounts, debts, tasks, or ledger rows remained
