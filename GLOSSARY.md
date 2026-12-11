# Home automation analytics

Operators use evidence from control systems to compare models under different conditions.

## Language

**Observed acceptability**:
The fraction of recorded time spent in the acceptable state.

**Stationary acceptability**:
The estimated long-run fraction of time in the acceptable state, calculated from the rates of user-initiated transitions out of each state. Each rate is the outgoing transition count divided by the time spent in that state.

**Rankable combination**:
A model and condition with enough evidence in an evaluation variant to calculate stationary acceptability. Both state durations must be positive, and at least one user-initiated transition must have occurred.

**Competition rank**:
One plus the number of combinations in the ranking population with a strictly higher stationary acceptability score. Exact ties share a rank.

**Common rankable population**:
The model-condition pairs for the selected control that are rankable in both evaluation variants. Both comparison ranks use this same population.

**Rank movement**:
The number of places a model-condition pair gains or loses from the selected Before variant to the selected After variant, using its competition rank in each.
