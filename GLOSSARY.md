# Model performance analytics

This project compares home-automation models under observed conditions using binary acceptability evidence.

## Language

**Control**:
A user-defined home-automation setting whose models are evaluated independently of those belonging to other controls.

**Model**:
An automation strategy being evaluated for a control, whether or not it currently drives that control. Materially changed behavior is evaluated under a new model identity so its evidence remains distinct.

**Condition**:
An externally determined context label under which a model is evaluated. Conditions can overlap, so their observations are not disjoint portions of time.

**Evaluation variant**:
A measurement definition for a control, including its acceptability rules and observation strategy. Examples include observing only active models or observing inactive models as well; changing the definition requires a new variant identity.

**Active model**:
A model currently driving the control. An inactive model can still be evaluated against the control's actual state when the control system supplies observations.

**Model-condition combination**:
A model evaluated under a particular condition; this is the unit compared in a performance ranking.

**Acceptability state**:
The external control system's binary classification of a model's proposed state as acceptable or unacceptable relative to the control's actual state.

**Stationary acceptability**:
The acceptable-state stationary probability of the binary CTMC estimated from holding durations and user-initiated transitions. It is the preference-oriented performance score used to rank model-condition combinations, not a forecast of actual automated occupancy.
_Avoid_: Observed acceptable-time percentage, preference schedule

**Observed acceptability**:
The fraction of observed duration classified as acceptable. It describes the collected history rather than the stationary distribution inferred from transition rates.

**Holding duration**:
Time spent classified as acceptable or unacceptable during eligible observation. Any cause of a classification change can switch which duration accrues.

**User-initiated transition**:
A change in acceptability caused by a user changing the control, evaluated separately for each eligible model against its proposed state. A user action that leaves the acceptability classification unchanged contributes no transition.

**Control system**:
The external system that determines observation eligibility and acceptability and measures holding durations and user-initiated transitions. It evaluates a user action using the same model proposal and eligibility captured immediately before that action.

**Observation eligibility**:
Whether a model-condition combination is being measured under a variant at a given moment. Entering or leaving eligibility does not itself contribute a transition, and no transition is inferred across an unobserved gap.
