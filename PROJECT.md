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
