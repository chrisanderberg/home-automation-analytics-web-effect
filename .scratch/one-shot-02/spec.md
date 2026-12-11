# Choose a lighting strategy under each condition

Status: ready-for-agent

## Problem Statement

When should the lights switch from daytime white to warm light? A fixed clock time, sunset, and a sundial time can perform differently under different conditions. The operator needs to see which strategies lead, what evidence supports that judgment, and whether choosing a different evaluation variant changes the answer. A condition with no usable evidence cannot support a choice.

## Solution

From home, select the lighting control and find both report choices together. Read down each condition’s column in the single-variant grid to find the leading model or joint leaders. Inspect a result, then switch to the two-variant comparison with the same control selected. The comparison explains movement among pairs that qualify on both sides. A homelab trial makes that task possible before the operator connects personal data.

## User Stories

1. As a homelab operator, I want to deploy the app to Docker with Alchemy so that I can try it from a fresh checkout.
2. As an operator, I want to manage controls, models, conditions, and evaluation variants in the browser so that the definitions match my experiment.
3. As an operator, I want separate controls for warming and dimming the lights so that their evidence stays independent.
4. As an integrator, I want to submit aggregate increments over HTTP so that my external control system can classify evidence and determine eligibility.
5. As an integrator, I want to record eligible observations for inactive models and overlapping conditions so that each eligible combination accumulates its own evidence.
6. As an operator, I want both reports discoverable from home under the same control so that I can move between them without reselecting it.
7. As an operator, I want every configured model and condition visible across variant changes so that I can see gaps in coverage.
8. As an operator, I want readable ranks, ties, colors, and a legend so that I can identify the leading models under each condition.
9. As an operator, I want distinct indications for missing observations and observed but unrankable evidence so that I can tell why a cell has no rank.
10. As an operator, I want to inspect both acceptability measures, the four counters, and diagnostics for a result so that I can judge the evidence behind it.
11. As an operator, I want to choose Before and After variants and see each comparable pair’s ranks and movement so that I can tell which choices changed.
12. As an operator, I want side-specific reasons for exclusions so that I can distinguish a lack of comparable evidence from unchanged ranks.
13. As an operator, I want a per-control CSV so that I can independently check totals and reuse the evidence.
14. As a homelab operator, I want definitions and evidence to survive container recreation so that I can redeploy without rebuilding the experiment.
15. As an operator trying the app, I want a repeatable lighting task and a separate answer key so that I can judge both report discoverability and numerical correctness.

## Implementation Decisions

- Use TypeScript and Effect, Foldkit for the browser, and Alchemy to deploy to Docker. The implementer chooses storage, data access, routes, labels, layout, and the interaction for inspecting evidence.
- Accumulate the four counters per control, model, condition, and evaluation variant. Durations are in milliseconds. Transitions count user-initiated changes in acceptability in each direction. Keep materially different strategies or measurement definitions distinguishable.
- Observed acceptability is acceptable duration divided by total duration. For stationary acceptability, let A and U be the two durations, R the transition count into acceptable, and F the transition count into unacceptable. The score is R×A / (R×A + F×U). Either duration zero or both counts zero makes a combination unrankable. With positive durations and only one observed transition direction, retain the rank and show a warning.
- Each single-variant cell uses its competition rank across all rankable model-condition pairs for that control and variant. Compare exact scores before display rounding. Keep the complete model and condition axes when changing variants, including wholly unobserved rows and columns.
- Show numeric ranks on a green–yellow–red scale from best through middle to worst relative position. Give an exact tie the color at the midpoint of its occupied positions. Explain the scale and cell states in a legend. A condition can have joint leaders or insufficient evidence.
- In the comparison, recompute both ranks over the common rankable population. Show Before and After ranks, places gained or lost (Before rank minus After rank), and unchanged positions. Make scores, stationary percentage-point change (After minus Before), counters, and warnings inspectable. Explain exclusions for pairs observed on either side and identify the absent or unrankable side. Give an explicit result when the common population is empty.
- Export one row per observed combination of the requested control. Preserve the prototype’s column order and names: model, condition, variant, acceptable_holding_ms, unacceptable_holding_ms, acceptable_to_unacceptable_transitions, unacceptable_to_acceptable_transitions. An unobserved control exports the same header with zero data rows.

## Testing Decisions

- Exercise the running Docker deployment through the browser and public HTTP API. Use the project’s TypeScript and framework tooling. The FastAPI reporting and browser checks provide reference examples. Compute expected results independently of the implementation.
- From a fresh checkout, run the documented Alchemy command and reach home. Configure the lighting example in the browser. Use multiple conditions, both variants, an exact tie, a missing cell, an unobserved model, an unobserved condition, and observed but unrankable evidence. Submit multiple known increments to the same combination over HTTP. Compare CSV totals with the increments. Use a second control to verify isolation and the empty export.
- Start the reporting trial at home. Find both choices, scan each condition for leaders, inspect one cell, switch variants, and switch report types. Verify complete axes, distinct cell states, global competition ranks, readable numbers, midpoint tie colors, legend, and retained control. Include scores equal only after rounding, zero durations, no transitions, and one-direction warnings.
- Use a hand-checkable score: equal durations of 100 ms, three transitions into acceptable and one out yield 50% observed and 75% stationary acceptability. For comparison, use a standalone winner absent After. If the other two pairs trade places, the displayed comparison ranks must move from 1 to 2 and 2 to 1. Check the absent-side reason and separately exercise disjoint rankable populations.
- Recreate the containers with their persistent storage. Reopen home and verify the configuration, CSV totals, and report results. Complete the repository’s review workflow on the integrated implementation, including a clean CodeRabbit run on the final changes or a reported blocker.

## Out of Scope

Driving physical lights, computing switch times, classifying raw device events, and bringing the experimental implementation or its tests onto main are outside this one-shot.

## Further Notes

For handoff, give the operator the lighting question and home URL first. Document prerequisites, sample setup, startup, and cleanup. Keep navigation hints and expected numerical results separate from the unaided task. Ask which models the operator would choose and which evidence supports or limits that choice.

Keep a friction log during implementation and the trial. In the retrospective, compare feedback with this spec, its acceptance checks, and the log. Propose focused lessons for main and wait for operator approval before editing or committing retrospective outcomes.
