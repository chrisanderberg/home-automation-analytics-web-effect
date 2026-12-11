# Lighting trial hints and answer key

## Navigation hints

From home, choose **Warm the lights**. Use **Rank within one variant** and select an evaluation variant. Read down each condition column and select a ranked or unrankable cell to inspect its evidence. Use **Compare two variants** with the same control and set Before and After in that order.

## Single-variant results

| Model and condition | Before score and rank | After score and rank |
| --- | --- | --- |
| Fixed clock, Clear | 75%, rank 1 | 25%, rank 2 |
| Sunset, Clear | 75%, rank 1 | 75%, rank 1 |
| Sundial, Clear | 0%, rank 4 with a warning | No observations |
| Fixed clock, Overcast | 25%, rank 3 | 20%, rank 3 |
| Sunset, Overcast | Unrankable, zero acceptable duration | Unrankable, no transitions |

All other cells have no observations. Both variants include all four models and all three conditions. Before ranks all four usable cells together. The tie occupies positions 1 and 2. Both cells use the color halfway between those positions, and the next rank is 3.

For Clear, Fixed clock and Sunset share the lead Before. Sundial scores 0% with only one transition direction observed, so its estimate needs more evidence. Sunset leads After, when Sundial has no evidence. Fixed clock is the only rankable model for Overcast in either variant. Rain has insufficient evidence in both. The trial gives a reason to prefer Sunset in Clear when using After and to gather more evidence if you need to choose between the joint Before leaders.

## Compare Before with After

| Pair | Before rank | After rank | Movement | Stationary change |
| --- | ---: | ---: | --- | ---: |
| Sunset, Clear | 1 | 1 | Unchanged | 0 pp |
| Fixed clock, Clear | 1 | 2 | Lost 1 place | −50 pp |
| Fixed clock, Overcast | 3 | 3 | Unchanged | −5 pp |

Sundial in Clear is excluded because After has no observations. Sunset in Overcast is excluded with the two unrankable reasons from the grid. The comparison recalculates ranks over the three pairs that qualify on both sides. Sunset stays at rank 1 while Fixed clock drops out of the tie.

## Check the arithmetic and export

For Fixed clock in Clear Before, add the two increments to get 100 ms acceptable, 100 ms unacceptable, one transition out of acceptable, and three into acceptable. Observed acceptability is 100 / 200 = 50%. Stationary acceptability is 300 / (300 + 100) = 75%. The Sunset tie is exact because 600 / (600 + 200) = 3/4 as well. For the other scored rows, the stationary fractions are 0/100 for Sundial Before, 100/400 for Fixed clock in Overcast Before and Clear After, 300/400 for Sunset in Clear After, and 100/500 for Fixed clock in Overcast After.

Fetch `/controls/trial-warming/data.csv` from the trial host. It should contain the following header and nine rows.

```csv
model,condition,variant,acceptable_holding_ms,unacceptable_holding_ms,acceptable_to_unacceptable_transitions,unacceptable_to_acceptable_transitions
fixed,clear,after,100,100,3,1
fixed,clear,before,100,100,1,3
fixed,overcast,after,100,100,4,1
fixed,overcast,before,100,100,3,1
sundial,clear,before,100,100,1,0
sunset,clear,after,100,100,1,3
sunset,clear,before,200,100,2,3
sunset,overcast,after,100,100,0,0
sunset,overcast,before,0,100,1,1
```

Fetch `/controls/trial-dimming/data.csv`. It should return the same header and zero rows.
