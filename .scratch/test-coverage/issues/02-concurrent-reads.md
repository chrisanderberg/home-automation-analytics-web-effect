# 02: Verify consistent reports during ingestion

Status: resolved

**What to build:** Verify that each CSV export, ranking, and two-variant comparison reports one coherent state while the control system submits observations.

**Blocked by:** None (can start immediately)

- [x] Submit a known sequence of uniquely keyed HTTP increments that changes the winning model. Coordinate reads and writes so the test exercises ingestion in progress.
- [x] Check each response against the possible complete committed states. For comparisons, verify both variants, counters, scores, and rank movement together. Separate requests may observe different states.
- [x] After ingestion finishes, verify the exact accumulated totals and final rankings.
