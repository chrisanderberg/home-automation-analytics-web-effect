# One-shot home automation analytics prototype

Status: ready-for-agent

## Problem Statement

An operator wants to know which automation strategy fits household preferences under a given condition. For example, should the lights switch from daytime white (around 5000 K) to warmer nighttime light (around 3000 K) at sunset, at a fixed clock time, or at a chosen sundial time? Dimming later at night is a separate control with its own candidate models, such as a clock time or a fixed interval after sunset.

The existing FastAPI prototype defines how evidence answers those questions. The operator wants to try a new application in the homelab and use the experience to decide what to keep in the next iteration.

## Solution

Build a TypeScript and Effect application with a Foldkit browser UI. Let the operator configure a control, collect evidence from an external control system, and explore the results in the browser. Preserve the prototype's analytical meaning and terminology. Give the agent freedom to improve the operator workflow and choose an appropriate database and Docker deployment design.

## User Stories

1. As an operator, I want to start the application on a homelab Docker host so that I can use it on my LAN.
2. As an operator, I want to create and manage controls, models, conditions, and evaluation variants so that I can describe the experiment I actually run.
3. As an operator, I want separate controls for color change and dimming so that each has its own candidates and rankings.
4. As an operator, I want materially changed models and measurement definitions to have distinct identities so that their evidence stays interpretable.
5. As a control system integrator, I want to submit holding durations and directional user-initiated transition counts through HTTP so that the application can accumulate externally classified observations.
6. As a control system integrator, I want to submit eligible observations for inactive models and overlapping conditions so that the report reflects the evaluation variant I defined.
7. As an operator, I want a browser ranking of model-condition combinations within a variant so that I can compare their stationary acceptability.
8. As an operator, I want observed acceptability and the underlying counters available alongside the estimate so that I can understand what was measured.
9. As an operator, I want ties, missing observations, and insufficient evidence to be distinguishable so that I can interpret the ranking.
10. As an operator, I want to compare two variants for one control so that I can see rank movement, score changes, and which combinations qualified for comparison.
11. As an operator, I want to export one control's evidence as CSV through the API so that I can inspect or reuse the measurements.
12. As a homelab operator, I want configuration and evidence to survive container recreation so that redeployment preserves my experiment.
13. As the maintainer, I want a friction log from implementation and the operator walkthrough so that I can decide what to change if I start again from main.

## Implementation Decisions

- Use the project glossary and preserve the FastAPI prototype's math and business rules. The external control system determines eligibility and acceptability. Accumulate increments per control, model, condition, and evaluation variant. Count only user-initiated changes in acceptability as transitions.
- Rank by exact stationary acceptability using competition ranks. Observed acceptability is a separate measure. Rounded display values cannot establish ties. Preserve diagnostic reasons and the prototype's handling of one-direction-only transitions.
- In a comparison, rerank each variant over the same set of combinations rankable on both sides. Preserve evidence for excluded combinations. Calculate stationary percentage-point change as After minus Before.
- Preserve the per-control CSV evidence contract, including its seven-column header for an unobserved control.
- Use Docker for the homelab target. Alchemy is optional for this experiment. Database selection, API routes, UI interactions, internal architecture, and packaging are delegated within the agreed behavioral constraints.

## Testing Decisions

- Exercise the running Docker deployment through the interfaces used by the operator and external control system. Configure the lighting example, submit multiple increments over HTTP, inspect both browser reports, and download the CSV. Include a second control to check isolation.
- Use identical evidence and expected outcomes from the FastAPI prototype's reporting and browser tests. Cover exact-score ties, scores equal only after rounding, zero holding duration, no transitions, one-direction-only estimates, and a combination rankable on only one side. Check scores, diagnostics, ordering, and shared-population rank movement.
- Check that CSV totals equal submitted increments and that empty exports contain the header. Recreate the containers with their persistent storage, reconnect from the LAN, and verify the configuration, totals, and reports. Record any deployment checks that could only be exercised locally.
- Verify observable behavior with the selected TypeScript tooling and complete the repository's code-review and CodeRabbit workflow before implementation handoff.

## Out of Scope

Controlling physical lights, calculating switch times, collecting raw device events, inferring household schedules, and merging the experimental implementation into main are outside this attempt.

## Further Notes

Keep a friction log on one-shot as issues arise. For each entry, record the attempted task, what happened, its consequence, and what might help next time. Include observations from the operator walkthrough and distinguish those from implementation difficulties. Keep the experiment and its evidence available for the retrospective.
