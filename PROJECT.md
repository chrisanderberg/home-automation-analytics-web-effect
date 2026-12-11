# Home Automation Analytics Web

The web app helps operators evaluate home automation strategies. It collects evidence from external control systems and lets an operator explore how models perform under different conditions.

## Responsibilities

- Let operators create and manage controls, models, conditions, and evaluation variants.
- Accept aggregate observations from external control systems. Each control system classifies observations as acceptable or unacceptable and submits increments for time spent in each state and user-initiated transitions in each direction.
- Accumulate those counters for each observed combination of control, model, condition, and evaluation variant.
- Make one control’s evidence available as CSV through the API.
- Provide interactive browser reports. Operators can view ranked model-condition performance within one evaluation variant and compare how rankings change across two variants.

## Technical direction

Use TypeScript and Effect for the application, Foldkit for the browser UI, and Alchemy for infrastructure. Define individual browser interactions when specifying the workflows they support.

## Prototype references

The FastAPI prototype in `../home-automation-analytics` provides working examples of data collection, configuration, CSV export, and browser reporting. Earlier experiments are available in the UTM host share.

These prototypes are sources of ideas and examples. A feature may start with a prototype workflow and evolve as its requirements become clearer.

## Homelab use and reuse

An operator should be able to install the app on a homelab and try a representative task before connecting personal data. Document the prerequisites, startup command, expected result, and cleanup. Keep the domain knowledge on main usable by people building their own personal software. Explain the operator need and the behavior they can rely on, including examples that make the distinction between correct and incorrect results clear.

## Reading reports in the browser

Starting at the home page, an operator can choose a control and find both report choices together: rank models within one evaluation variant, or compare Before and After variants. Switching report types keeps the selected control. Give each choice a label that describes the question it answers.

The single-variant overview is a grid with one row for every model associated with the selected control and one column for every condition associated with that control. Show every model–condition combination, including entire rows or columns with no observations in the selected variant. Changing variants preserves both axes. Each populated, rankable cell displays its global competition rank across that variant. Use the prototype's green–yellow–red gradient to show relative position: each exact-score tie group takes the color at the midpoint of the positions it occupies. Include a legend and readable ranks. Distinguish absent evidence from unrankable evidence in the grid. Make supporting scores, counters, and diagnostics available for inspection.

Evaluate the experience starting from home with a sample control containing several models and conditions, including a model and a condition with no observations. Check that the grid axes match the control’s complete model and condition lists. Find both reports without a deep link, identify the strongest model under each condition by scanning the grid, and inspect the evidence for one result. Include a tie and a missing observation so the trial checks what the colors and cell labels communicate.
