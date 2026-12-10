# 02: Submit observations and export one control’s evidence

Status: ready-for-agent

**What to build:** Let an external control system submit aggregate increments over HTTP and let an operator retrieve the accumulated evidence for one control as CSV.

**Blocked by:** 01

- [ ] Accumulate the two holding durations and two directional user-initiated transition counts for each control, model, condition, and evaluation variant. Preserve the prototype’s classification and eligibility semantics.
- [ ] Submit multiple increments, including eligible observations for inactive models and overlapping conditions. Verify each exported total against the input.
- [ ] Verify the seven-column CSV contract, header-only output for an unobserved control, and isolation from a second control.
