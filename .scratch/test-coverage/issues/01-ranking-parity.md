# 01: Verify ranking and comparison parity

Status: resolved

**What to build:** Protect the analytical meaning of the reports with hand-calculated lighting examples and deterministic FastAPI reference cases.

**Blocked by:** None (can start immediately)

- [x] With equal holding durations, verify that sunset scores 75% and fixed clock time scores 50% stationary acceptability while both show 50% observed acceptability.
- [x] Verify complete rankings and comparisons for exact ties, distinct scores that round alike, zero durations, missing observations, one-direction-only estimates, exclusions, and signed After-minus-Before changes.
- [x] Commit reference inputs, expected outputs, and their FastAPI provenance. Run the checks from a standalone checkout using fixed expectations.
