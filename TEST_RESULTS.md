# Test Results

Date: 2026-12-28  
Build: V5.10  
Environment: isolated Cursor browser at `http://127.0.0.1:8765/`  
Owner Brave / GitHub Pages data was not opened.

## Unit checks (`tests.html`)

All 60 checks passed.

Existing money, backup, planning, appearance, Search, owner, and correction checks remained green. New checks covered:

- available EUR subtracts savings allocations
- available EUR ignores archived balances
- Finance Available EUR uses unallocated funds
- savings rings cap displayed progress at 100

## Live checks

- Isolated year simulation: account balance €11,573.00, Weekly reserve €4,186.00, Available EUR €7,387.00
- Finance hero and Available EUR card both showed €7,387.00, with balance €11,573.00 still visible
- Goals & Budgets still showed Unallocated €7,387.00
- Weekly reserve ring showed 100% on Finance and Dashboard after the €4,000.00 target was passed
- Keep EUR account card still showed the €11,573.00 ledger balance
- Phone 390 px Finance had no horizontal overflow
- Settings showed v5.10

## Isolated data after verification

- Simulated 2026 year remains in the isolated Cursor browser only
- Owner Brave / GitHub Pages IndexedDB was not opened or modified
