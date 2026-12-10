import type { EvidenceRow } from "./evidence.ts";

/** An exact ratio with a positive denominator. */
export type Ratio = Readonly<{ numerator: bigint; denominator: bigint }>;

export function compareRatios(a: Ratio, b: Ratio): number {
  const difference = a.numerator * b.denominator - b.numerator * a.denominator;
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}

/** Exact difference for a percentage-point change, before display rounding. */
export function subtractRatios(a: Ratio, b: Ratio): Ratio {
  return {
    numerator: a.numerator * b.denominator - b.numerator * a.denominator,
    denominator: a.denominator * b.denominator,
  };
}

/** Format a ratio as a percentage with six decimal places, rounding ties to even. */
export function percentage({ numerator, denominator }: Ratio): string {
  const negative = numerator < 0n;
  const scaled = (negative ? -numerator : numerator) * 100_000_000n;
  let units = scaled / denominator;
  const twiceRemainder = 2n * (scaled % denominator);
  if (twiceRemainder > denominator || (twiceRemainder === denominator && units % 2n === 1n)) {
    units += 1n;
  }
  const sign = negative && units !== 0n ? "-" : "";
  return `${sign}${units / 1_000_000n}.${String(units % 1_000_000n).padStart(6, "0")}`;
}

export function diagnoseEvidence(row: EvidenceRow) {
  const reasons: string[] = [];
  const {
    acceptable_holding_ms: acceptable,
    unacceptable_holding_ms: unacceptable,
    acceptable_to_unacceptable_transitions: au,
    unacceptable_to_acceptable_transitions: ua,
  } = row;
  if (acceptable === 0n) reasons.push("zero acceptable holding duration");
  if (unacceptable === 0n) reasons.push("zero unacceptable holding duration");
  if (au === 0n && ua === 0n) reasons.push("no user-initiated transitions");
  if (reasons.length) return { status: "unranked" as const, reasons };
  if (au === 0n || ua === 0n) {
    return { status: "one_direction_only" as const, reasons: ["only one transition direction observed"] };
  }
  return { status: "ranked" as const, reasons };
}

export function assessEvidence(evidence: EvidenceRow) {
  const diagnostics = diagnoseEvidence(evidence);
  const acceptable = evidence.acceptable_holding_ms;
  const unacceptable = evidence.unacceptable_holding_ms;
  const duration = acceptable + unacceptable;
  const numerator = evidence.unacceptable_to_acceptable_transitions * acceptable;
  return {
    evidence,
    ...diagnostics,
    stationary: diagnostics.status === "unranked" ? null : {
      numerator,
      denominator: numerator + evidence.acceptable_to_unacceptable_transitions * unacceptable,
    },
    observed: duration === 0n ? null : { numerator: acceptable, denominator: duration },
  };
}

function compareIdentifiers(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Assign competition ranks over the supplied population only. */
export function rankEvidence(rows: readonly EvidenceRow[]) {
  const ordered = rows.map(assessEvidence).sort((a, b) => {
    const scoreOrder = a.stationary && b.stationary ? compareRatios(b.stationary, a.stationary)
      : Number(b.stationary !== null) - Number(a.stationary !== null);
    return scoreOrder
      || compareIdentifiers(a.evidence.model, b.evidence.model)
      || compareIdentifiers(a.evidence.condition, b.evidence.condition);
  });

  let previous: Ratio | null = null;
  let rank = 0;
  return ordered.map((row, index) => {
    if (!row.stationary) return { ...row, rank: null };
    if (!previous || compareRatios(previous, row.stationary) !== 0) rank = index + 1;
    previous = row.stationary;
    return { ...row, rank };
  });
}
