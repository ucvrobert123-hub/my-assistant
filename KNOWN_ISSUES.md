# Known Issues

## External dependency

- No AI provider is configured by default. The assistant correctly reports that it is unavailable.
- Direct browser calls to many model APIs fail because of CORS or missing server-side secrets. Use `tools/ai-proxy.ps1` with `MY_ASSISTANT_AI_ENDPOINT` and `MY_ASSISTANT_AI_KEY`, then set the Settings proxy URL to `http://127.0.0.1:8787/v1/chat`.
- Browser notifications depend on permission and browser support. Closed-app delivery is not guaranteed.
- Background push is unavailable without a push server.

## Medium

- Shopping list selection is kept in memory. After a full reload, Shopping opens the default list even if another list was selected.

## Low

- The floating assistant button can overlap dashboard cards on smaller screens.
- A default shopping list is created automatically when Shopping opens.
- Existing RON debts created before the V5.0 repair may still have opening entries stored with currency `EUR`. New RON debts store `RON`.
- Weekly Review snapshot archive still labels saved flow with EUR formatting.

## Resolved in V5.1

- Long form Save below the first view
- Goal Center full-page reload after goal saves
- Search creating a shopping list immediately
- Shopping checkout UI limited to EUR accounts
- Finance UI writes not emitting dashboard events
- Assistant context ignoring the user query
- Missing provider timeout, retry, and rate-limit handling
