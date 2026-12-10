# 04: Compare two evaluation variants

Status: resolved

**What to build:** Let an operator select Before and After variants for one control and inspect the changes in the browser.

**Blocked by:** 02

- [x] Rerank both variants over combinations rankable on both sides. Compare ordering, ties, and movement in competition-rank places against the prototype on identical evidence.
- [x] Verify the stationary percentage-point change is After minus Before. Keep excluded evidence and diagnostics visible, including when only one side is rankable or the common population is empty.
- [x] Exercise variant selection and inspect the resulting comparison in Chromium with failure diagnostics.
