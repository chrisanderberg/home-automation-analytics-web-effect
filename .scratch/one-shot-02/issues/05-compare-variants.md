# 05: Explain rank movement between variants

Status: ready-for-agent
Blocked by: 02, 03

**What to build:** Show whether the leading strategies change when the operator evaluates comparable evidence under two variants.

- [ ] Select Before and After within the same control. Recompute exact-score competition ranks over pairs rankable on both sides.
- [ ] Verify that when the standalone winner is absent After and the two remaining pairs swap positions, their comparison ranks move from 1 to 2 and 2 to 1. Also verify unchanged movement.
- [ ] Inspect Before and After ranks, scores, counters, warnings, places gained or lost, and stationary percentage-point change calculated as After minus Before.
- [ ] For excluded pairs observed on either side, identify the side and reason evidence is missing or unrankable. Present an explicit empty comparison when the rankable populations are disjoint.
