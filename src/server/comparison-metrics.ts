import type { EvidenceRow } from "./evidence.ts";

// Kept together so the comparison and single-variant ranking can share the same calculations.
type Ratio = { numerator: bigint; denominator: bigint };

export function percentage({ numerator, denominator }: Ratio) {
  const scaled = (numerator < 0n ? -numerator : numerator) * 100_000_000n;
  let units = scaled / denominator;
  const twiceRemainder = 2n * (scaled % denominator);
  if (twiceRemainder > denominator || (twiceRemainder === denominator && units % 2n === 1n)) units++;
  const sign = numerator < 0n && units !== 0n ? "-" : "";
  return `${sign}${units / 1_000_000n}.${String(units % 1_000_000n).padStart(6, "0")}`;
}

export function measure(row: EvidenceRow) {
  const { acceptable_holding_ms: acceptable, unacceptable_holding_ms: unacceptable,
    acceptable_to_unacceptable_transitions: au, unacceptable_to_acceptable_transitions: ua } = row;
  const reasons: string[] = [];
  if (acceptable === 0n) reasons.push("zero acceptable holding duration");
  if (unacceptable === 0n) reasons.push("zero unacceptable holding duration");
  if (au === 0n && ua === 0n) reasons.push("no user-initiated transitions");

  const numerator = ua * acceptable;
  const score = reasons.length ? null : { numerator, denominator: numerator + au * unacceptable };
  if (score && (au === 0n || ua === 0n)) reasons.push("only one transition direction observed");

  const duration = acceptable + unacceptable;
  return {
    score,
    reasons,
    observed: duration ? percentage({ numerator: acceptable, denominator: duration }) : null,
  };
}

export function subtract(after: Ratio, before: Ratio): Ratio {
  return {
    numerator: after.numerator * before.denominator - before.numerator * after.denominator,
    denominator: after.denominator * before.denominator,
  };
}

export function competitionRanks<Combination>(
  rows: readonly Combination[],
  score: (row: Combination) => Ratio,
) {
  const compare = (left: Combination, right: Combination) => {
    const { numerator } = subtract(score(right), score(left));
    return numerator < 0n ? -1 : numerator > 0n ? 1 : 0;
  };
  const ordered = [...rows].sort(compare);
  let rank = 0;
  return new Map(ordered.map((row, index) => {
    if (index === 0 || compare(row, ordered[index - 1]) !== 0) rank = index + 1;
    return [row, rank];
  }));
}
