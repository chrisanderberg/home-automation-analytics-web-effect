# Working in this repository

Read `PROJECT.md` before drafting a spec or implementing a feature. Use the project goals, the user’s decisions, and the agreed feature spec to determine required behavior.

When exploring a feature, consult the FastAPI prototype or earlier experiments for relevant examples. If a prototype behavior is worth carrying forward, describe the operator need it serves in the feature spec.

Use the installed Matt Pocock skills for requirements, specs, tickets, and implementation. Use the TypeScript and framework tooling selected for this project to check and test changes. Verify observable behavior through the interface affected by the change, such as submitting observations through the HTTP API or inspecting a report in the browser.

During `implement-spec`, run CodeRabbit directly on the integrated changes before handoff. Address findings, verify fixes with the project’s tooling, and rerun CodeRabbit until the final changes receive a clean review. Report the result or any blocker. This workflow uses the CodeRabbit CLI directly and requires no Git hook or Python review script.

## Agent skills

During `grill-with-docs`, walk a representative prototype task from its normal entry point with the operator. In `to-spec`, describe what the operator needs to find, see, and decide. Carry explicit project requirements into the spec and tickets unless the operator agrees to change them. Specify shared navigation before splitting related screens into tickets with `to-tickets`. Use `implement-spec` for implementation.

- For publishing, fetching, and closing local specs and tickets, read `docs/agents/issue-tracker.md`.
- For triage status values, read `docs/agents/triage-labels.md`.
- For glossary terms and architecture decisions, read `docs/agents/domain.md`.

For every code review and implementation handoff, follow the complete `code-review` skill, including its CodeRabbit completion gate.

## One-shot experiment

Capture the operator's requirements on `one-shot` before development. Record which prototype behaviors matter and which decisions the operator delegates. Use the agreed spec to guide a single implementation attempt on that branch. During the retrospective, compare the result with the acceptance criteria and record what to carry into the next iteration on `main`. Keep the experimental implementation on `one-shot`.

## Evaluating a one-shot

At handoff, give the operator a repeatable trial from a fresh checkout using sample evidence. Include startup commands and cleanup. Give the operator the task and home URL first. Provide expected results separately so the operator can try finding both reports unaided. Give the operator a way to judge whether the result answers their automation question as well as a way to check numerical correctness.

For the reporting trial, populate a control with several models and conditions. Include an exact tie, a missing cell, a model with no observations, and a condition with no observations. Ask the operator to find both reports, scan the grid to identify which models lead under each condition where ranks exist, and inspect the evidence for one result.

After the operator tries it, compare their feedback with the spec, acceptance criteria, tests, and friction log. For each consequential mismatch, identify what earlier guidance would have helped the next agent, or record the open question if the requirement is still unsettled. Present specific proposed edits for discussion and wait for operator approval before editing files or committing retrospective outcomes. Bring approved lessons to `main` as focused edits to project goals, vocabulary, examples, and workflow instructions. Keep the implementation and its experiment-specific tests on the experiment branch. As requirements settle, an implementation-independent executable contract can join the docs on main when the operator agrees on the behavior it guarantees.
