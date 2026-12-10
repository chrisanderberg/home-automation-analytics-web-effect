# 05: Provide fast checks and one full-suite command

Status: ready-for-agent

**What to build:** Make the approved coverage repeatable for developers and agents from a standalone checkout.

**Blocked by:** 01, 02, 03, 04

- [ ] Document and verify a fast command for math and public HTTP checks.
- [ ] Provide one documented command that exercises the full suite, including concurrent reads, Docker recovery and the Chromium walkthrough, with isolated test data.
- [ ] Run the full command twice without manual cleanup. Verify that a failing check produces an actionable diagnostic and a failing exit status.
