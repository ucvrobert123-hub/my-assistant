# Known Issues

- No AI provider is configured by default. The assistant correctly reports that it is unavailable.
- Direct browser calls to many model APIs will fail because of CORS or missing server-side secrets. A proxy is not included.
- Browser notifications depend on permission and browser support. Closed-app delivery is not guaranteed.
- Shopping checkout into Finance still records EUR only, as in V4.
- Goal Center still reloads the page after some goal edits.
- Dashboard greeting refresh runs on a one-minute timer while Dashboard is open.
- Viewports 430, 768, 1024, 1440, and 1920 were not individually measured in the latest pass.
- Backup restore was not re-tested after the version 3 backup format change.
- A default shopping list is created automatically when Shopping opens.
