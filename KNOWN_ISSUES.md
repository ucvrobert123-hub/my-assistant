# Known Issues

- No AI provider is configured by default. The assistant correctly reports that it is unavailable.
- Direct browser calls to many model APIs will fail because of CORS or missing server-side secrets. A proxy is not included.
- Browser notifications depend on permission and browser support. Closed-app delivery is not guaranteed.
- Shopping checkout into Finance still records EUR only, as in V4.
- Goal Center still reloads the page after some goal edits.
- Dashboard greeting refresh runs on a one-minute timer while Dashboard is open.
- A default shopping list is created automatically when Shopping opens.
- Long form dialogs can place Save below the first view. The dialog scrolls, and Save remains reachable.
- Search command `Create shopping list` creates a list named `Shopping list` immediately.
- Existing RON debts created before this repair may still have opening entries stored with currency `EUR`. New RON debts store `RON`. Amounts remain usable because remaining debt is summed by debt id.
- Leaving the Settings API key field empty keeps the saved key. There is no separate Clear key control.
