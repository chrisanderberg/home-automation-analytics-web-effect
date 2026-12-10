// Reference outputs recorded from the FastAPI prototype at fb3abfbb927e81eda5da5fa0dec9b21ecd9467e9.
// analytics.calculations.ranking and comparison produced the ranks, scores and diagnostics.
// Inputs adapt tests/test_reporting.py and tests/test_comparison.py, with B in two
// conditions to check combination identity and 1/512 and 3/512 to check rounding ties.
// Comparison uses the prototype's presentation order (After rank, then identity).
// Empty markers become null, and percentage-point changes omit + as in the web API.

// Model, condition, variant, acceptable ms, unacceptable ms, A→U transitions, U→A transitions.
export const observations = [
  ["B", "day", "after", "100", "100", "2", "6"],
  ["A", "day", "before", "100", "100", "1", "3"],
  ["A", "day", "after", "100", "100", "1", "1"],
  ["B", "day", "before", "100", "100", "1", "1"],
  ["B", "night", "before", "1", "1", "1", "1"],
  ["B", "night", "after", "1", "1", "1", "3"],
  ["precision-a", "day", "before", "9223372036854775807", "9223372036854775807", "1000000000000", "1000000000000"],
  ["precision-z", "day", "before", "9223372036854775807", "9223372036854775807", "1000000000000", "1000000000001"],
  ["precision-a", "day", "after", "9223372036854775807", "9223372036854775807", "1000000000000", "1000000000001"],
  ["precision-z", "day", "after", "9223372036854775807", "9223372036854775807", "1000000000000", "1000000000000"],
  ["no-acceptable", "day", "before", "0", "100", "0", "1"],
  ["no-acceptable", "day", "after", "900000", "100000", "9", "1"],
  ["no-duration", "day", "before", "0", "0", "1", "0"],
  ["no-transitions", "day", "after", "100", "100", "0", "0"],
  ["no-unacceptable", "day", "after", "100", "0", "1", "0"],
  ["only-after", "day", "after", "10", "20", "1", "2"],
  ["only-before", "day", "before", "100", "100", "0", "2"],
  ["one-direction", "day", "before", "100", "100", "2", "0"],
  ["one-direction", "day", "after", "100", "100", "0", "2"],
  ["round-even", "day", "before", "1", "511", "1", "1"],
  ["round-even", "day", "after", "3", "509", "1", "1"],
] as const;

// Model, condition, rank, stationary %, observed %, status, reasons.
export const ranking = {
  before: [
    ["only-before", "day", 1, "100.000000", "50.000000", "one_direction_only", ["only one transition direction observed"]],
    ["A", "day", 2, "75.000000", "50.000000", "ranked", []],
    ["precision-z", "day", 3, "50.000000", "50.000000", "ranked", []],
    ["B", "day", 4, "50.000000", "50.000000", "ranked", []],
    ["B", "night", 4, "50.000000", "50.000000", "ranked", []],
    ["precision-a", "day", 4, "50.000000", "50.000000", "ranked", []],
    ["round-even", "day", 7, "0.195312", "0.195312", "ranked", []],
    ["one-direction", "day", 8, "0.000000", "50.000000", "one_direction_only", ["only one transition direction observed"]],
    ["no-acceptable", "day", null, null, "0.000000", "unranked", ["zero acceptable holding duration"]],
    ["no-duration", "day", null, null, null, "unranked", ["zero acceptable holding duration", "zero unacceptable holding duration"]],
  ],
  after: [
    ["one-direction", "day", 1, "100.000000", "50.000000", "one_direction_only", ["only one transition direction observed"]],
    ["B", "day", 2, "75.000000", "50.000000", "ranked", []],
    ["B", "night", 2, "75.000000", "50.000000", "ranked", []],
    ["precision-a", "day", 4, "50.000000", "50.000000", "ranked", []],
    ["A", "day", 5, "50.000000", "50.000000", "ranked", []],
    ["no-acceptable", "day", 5, "50.000000", "90.000000", "ranked", []],
    ["only-after", "day", 5, "50.000000", "33.333333", "ranked", []],
    ["precision-z", "day", 5, "50.000000", "50.000000", "ranked", []],
    ["round-even", "day", 9, "0.585938", "0.585938", "ranked", []],
    ["no-transitions", "day", null, null, "50.000000", "unranked", ["no user-initiated transitions"]],
    ["no-unacceptable", "day", null, null, "100.000000", "unranked", ["zero unacceptable holding duration"]],
  ],
} as const;

// Model, condition, shared Before rank, shared After rank, rank change, stationary change (pp).
export const compared = [
  ["one-direction", "day", 7, 1, -6, "100.000000"],
  ["B", "day", 3, 2, -1, "25.000000"],
  ["B", "night", 3, 2, -1, "25.000000"],
  ["precision-a", "day", 3, 4, 1, "0.000000"],
  ["A", "day", 1, 5, 4, "-25.000000"],
  ["precision-z", "day", 2, 5, 3, "0.000000"],
  ["round-even", "day", 6, 7, 1, "0.390625"],
] as const;

// Model and condition ordered by identity. A missing side has no observation in that variant.
export const excluded = [
  ["no-acceptable", "day"],
  ["no-duration", "day"],
  ["no-transitions", "day"],
  ["no-unacceptable", "day"],
  ["only-after", "day"],
  ["only-before", "day"],
] as const;
