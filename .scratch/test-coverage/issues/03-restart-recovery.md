# 03: Verify durability and retries across restarts

Status: ready-for-agent

**What to build:** Verify persistence and retry semantics on an isolated Docker deployment through the public interfaces.

**Blocked by:** None (can start immediately)

- [ ] Exercise orderly container recreation and abrupt application termination with persistent storage.
- [ ] Verify each acknowledged submission survives. Reopen the configuration and compare the evidence and report results with their expected values after recovery.
- [ ] Exercise an interrupted exchange where the client cannot use the response. Retry after recovery with the original key and verify exactly one contribution in the CSV whether the initial attempt committed or the retry supplied it.
