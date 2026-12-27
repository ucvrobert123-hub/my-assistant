# Known Issues

## External dependency

- No AI provider is configured by default. The assistant correctly reports that it is unavailable.
- Direct browser calls to many model APIs fail because of CORS or missing server-side secrets. Use `tools/ai-proxy.ps1` with `MY_ASSISTANT_AI_ENDPOINT` and `MY_ASSISTANT_AI_KEY`, then set the Settings proxy URL to `http://127.0.0.1:8787/v1/chat`.
- Browser notifications depend on permission and browser support. Closed-app delivery is not guaranteed.
- Background push is unavailable without a push server.

## Remaining

- Historical RON records, if present in an older database, are preserved and shown with their original currency. They are not converted. New writes use EUR only.
- Existing RON debts created before the V5.0 repair may still have opening entries stored with currency `EUR`. Those original records are left unchanged.
- Backup JSON is not encrypted. Anyone with the file can read it.
- An API key saved on this device remains readable to anyone who can open the same browser profile. Session-only storage is available only if the key is entered again after the tab closes.
- Native Android packaging has not been built or tested.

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
