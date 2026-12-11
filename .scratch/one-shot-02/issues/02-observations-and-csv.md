# 02: Submit observations and verify them by CSV

Status: resolved
Blocked by: 01

**What to build:** Let an external control system submit classified evidence and an operator independently verify the accumulated totals.

- [x] Submit multiple HTTP increments for one control, model, condition, and variant. Verify the sum of each holding duration in milliseconds and each directional user-initiated transition count.
- [x] Submit eligible evidence for inactive models and overlapping conditions. Verify each combination accumulates independently, including across variants.
- [x] Download the control’s CSV and verify one row per observed combination, the spec’s exact seven-column header and order, and isolation from another control. An unobserved control exports the header and zero rows.
