# Test coverage for the one-shot application

Status: ready-for-agent

## Problem Statement

An operator comparing sunset with a fixed clock time needs to know whether a change in rank reflects the evidence. A rounding error, an inconsistent read during ingestion, or a duplicated increment after restart could change that decision. The current suite exercises representative HTTP and browser workflows. The larger parity check and the container recreation walkthrough were performed during implementation and need repeatable regression coverage.

## Solution

Extend coverage on the one-shot branch through three existing interfaces: the analytical calculations, the public HTTP API, and the Foldkit UI in Chromium. Provide fast math and API checks for development and one documented command for the full Docker and Chromium suite.

## User Stories

1. As an operator, I want a lighting example I can calculate by hand, so that I can tell why one schedule ranks above another.
2. As a maintainer, I want committed FastAPI reference cases, so that I can verify parity from a standalone checkout.
3. As an operator, I want ties, one-direction-only estimates, and insufficient evidence covered, so that I can interpret the rankings correctly.
4. As an operator, I want both variants ranked over their common rankable population, so that rank movement has a consistent meaning.
5. As an integrator, I want a CSV export taken during ingestion to contain a consistent set of counters for one control, so that I can reuse the evidence.
6. As an operator, I want each report's scores and ranks to agree with the evidence in that response, so that I can trust a report while observations arrive.
7. As a homelab operator, I want acknowledged evidence and its definitions to survive orderly recreation and abrupt application stops, so that a restart preserves my experiment.
8. As an integrator, I want a retry after a lost response to contribute exactly once, so that I can recover without knowing whether the original request committed.
9. As an operator, I want a browser walkthrough that configures competing models, switches variants, and inspects the evidence, so that the suite exercises the decisions I make.
10. As a developer, I want quick feedback during changes and a repeatable full run before handoff, so that I can reproduce failures.

## Implementation Decisions

- Preserve the glossary, observation receipt contract, exact arithmetic, competition ranks, and existing report semantics.
- Record reference inputs, expected outputs, and their FastAPI provenance together. Expected results stay fixed during a test run. Running the tests requires only the one-shot checkout and its documented dependencies.
- Exercise restart tests on an isolated Docker deployment with persistent storage. Cover both orderly container recreation and abrupt termination of the application process.
- Keep the choice of test runner, fixture representation, and concurrency coordination with the implementer.

## Testing Decisions

- **Analytical parity.** Use hand-calculated cases alongside a broader deterministic reference set. For example, with equal positive holding durations, a sunset model with three unacceptable-to-acceptable transitions and one reverse transition has 75% stationary acceptability. A fixed-clock model with one transition each way has 50%. Both have 50% observed acceptability. Verify complete report results, including exact ordering when displayed scores round alike, competition ties, zero durations, missing observations, one-direction-only estimates, exclusions, and signed After-minus-Before changes.
- **Concurrent reads.** Submit uniquely keyed increments through HTTP while requesting CSV exports, rankings, and comparisons. Use a known sequence of committed states so every response can be checked against a possible complete state. Include writes that change the winner. For a comparison, check both variants, their evidence, and rank movement together. Separate requests may legitimately observe different states. Verify final totals after ingestion completes.
- **Recovery.** Capture configuration, evidence, and report results before each restart and verify them through public interfaces afterward. Exercise an acknowledged write and an interrupted exchange where the client cannot use the response. Resubmit the latter with its original key after recovery and check the exact final totals. The result must contain one contribution whether the first attempt committed or the retry supplied it.
- **Browser workflow.** Configure the lighting experiment, inspect the winner and its evidence, switch evaluation variants, and distinguish a poor score from missing or unrankable evidence. Keep browser failure diagnostics. Use focused checks for arithmetic edge cases and Chromium for interactions whose outcome the operator sees.
- **Repeatability.** Run fast math and HTTP checks during development. The documented full-suite command must also exercise the Docker lifecycle and Chromium walkthrough, report failures, and be repeatable with isolated test data. Reuse the existing Playwright cases and the FastAPI reporting and concurrent-write tests as prior art.

## Out of Scope

Features present only in the FastAPI prototype, new reporting semantics, database replacement, and performance benchmarking are outside this coverage effort.

## Further Notes

Success is measured by the regressions the suite detects. Test counts and line counts are descriptive only.
