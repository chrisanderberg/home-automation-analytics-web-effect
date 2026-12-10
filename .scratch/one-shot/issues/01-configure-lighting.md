# 01: Configure a lighting experiment in Docker

Status: ready-for-agent

**What to build:** Run the TypeScript and Effect application in Docker. Choose and configure persistent storage and build the Foldkit screens needed to manage an experiment.

**Blocked by:** None (can start immediately)

- [ ] From a browser, configure the evening color change and late-night dimming as separate controls. Create and manage their models, conditions, and evaluation variants. Material changes to models or measurement definitions can receive distinct identities.
- [ ] Document startup and LAN access. Recreate containers using the same storage and verify that the configured experiment survives.
- [ ] Provide a repeatable Chromium test that creates a control through the form and finds it after reload. On failure, capture the failed step, browser errors, and a screenshot or browser trace.
- [ ] Correlate a create-control HTTP request with its Effect operation and database write using locally accessible telemetry. Exercise a rejected request and identify the reason from diagnostic output.
- [ ] Start the friction log. Record the attempted task, consequence, and potential improvement as difficulties arise throughout the build.
