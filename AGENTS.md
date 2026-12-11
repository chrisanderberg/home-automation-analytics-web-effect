# Working in this repository

Read `PROJECT.md` before drafting a spec or implementing a feature. Use the project goals, the user’s decisions, and the agreed feature spec to determine required behavior.

When exploring a feature, consult the FastAPI prototype or earlier experiments for relevant examples. If a prototype behavior is worth carrying forward, describe the operator need it serves in the feature spec.

Use the installed Matt Pocock skills for requirements, specs, tickets, and implementation. Use the TypeScript and framework tooling selected for this project to check and test changes. Verify observable behavior through the interface affected by the change, such as submitting observations through the HTTP API or inspecting a report in the browser.

During `implement-spec`, run CodeRabbit directly on the integrated changes before handoff. Address findings, verify fixes with the project’s tooling, and rerun CodeRabbit until the final changes receive a clean review. Report the result or any blocker. This workflow uses the CodeRabbit CLI directly and requires no Git hook or Python review script.

## Agent skills

Use `grill-with-docs` to work through requirements with the operator and consult the reference prototypes. Use `to-spec` to capture agreed outcomes and observable acceptance criteria. For ticketed development, use `to-tickets` and `implement-spec`.

- For publishing, fetching, and closing local specs and tickets, read `docs/agents/issue-tracker.md`.
- For triage status values, read `docs/agents/triage-labels.md`.
- For glossary terms and architecture decisions, read `docs/agents/domain.md`.

For every code review and implementation handoff, follow the complete `code-review` skill, including its CodeRabbit completion gate.

## One-shot experiment

Capture the operator's requirements on `one-shot` before development. Record which prototype behaviors matter and which decisions the operator delegates. Use the agreed spec to guide a single implementation attempt on that branch. During the retrospective, compare the result with the acceptance criteria and record what to carry into the next iteration on `main`. Keep the experimental implementation on `one-shot`.

## Evaluating a one-shot

At handoff, give the operator a repeatable trial from a fresh checkout using sample evidence. Include the commands, what to inspect, the expected result, and how to remove trial data. Give the operator a way to judge whether the result answers their automation question as well as a way to check numerical correctness.

After the operator tries it, compare their feedback with the acceptance criteria and the friction log. For each consequential mismatch, identify what earlier guidance would have helped the next agent, or record the open question if the requirement is still unsettled. Bring those lessons to main as focused edits to project goals, vocabulary, examples, and workflow instructions. Keep the implementation and its experiment-specific tests on the experiment branch. As requirements settle, an implementation-independent executable contract can join the docs on main when the operator agrees on the behavior it guarantees.
