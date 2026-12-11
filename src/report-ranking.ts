import type { EvidenceCounters } from "./evidence.ts";

export type { EvidenceCounters } from "./evidence.ts";

/** An exact ratio with a positive denominator. */
export type ExactScore = Readonly<{ numerator: bigint; denominator: bigint }>;

export function assessEvidence(counters: EvidenceCounters) {
  const {
    acceptable_holding_ms: acceptable,
    unacceptable_holding_ms: unacceptable,
    acceptable_to_unacceptable_transitions: out,
    unacceptable_to_acceptable_transitions: into,
  } = counters;
  const diagnostics: string[] = [];
  if (acceptable === 0n) diagnostics.push("Zero acceptable holding duration.");
  if (unacceptable === 0n) diagnostics.push("Zero unacceptable holding duration.");
  if (into === 0n && out === 0n) diagnostics.push("No user-initiated transitions.");

  const total = acceptable + unacceptable;
  const numerator = into * acceptable;
  const stationary = diagnostics.length ? null : { numerator, denominator: numerator + out * unacceptable };
  if (stationary && (into === 0n || out === 0n)) {
    diagnostics.push("Only one transition direction observed.");
  }
  return {
    observed: total === 0n ? null : { numerator: acceptable, denominator: total },
    stationary,
    diagnostics,
  };
}

function compareScores(a: ExactScore, b: ExactScore) {
  const difference = a.numerator * b.denominator - b.numerator * a.denominator;
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}

export function rankScores<K>(entries: readonly { key: K; score: ExactScore }[]) {
  const ordered = [...entries].sort((a, b) => compareScores(b.score, a.score));
  const ranks = new Map<K, { rank: number; position: number }>();
  for (let first = 0; first < ordered.length;) {
    let last = first;
    while (last + 1 < ordered.length && compareScores(ordered[first].score, ordered[last + 1].score) === 0) {
      last++;
    }
    const position = (first + last) / (2 * Math.max(1, ordered.length - 1));
    for (let index = first; index <= last; index++) {
      ranks.set(ordered[index].key, { rank: first + 1, position });
    }
    first = last + 1;
  }
  return ranks;
}

export function formatPercent(score: ExactScore | null) {
  if (!score) return "Unavailable";
  const { numerator, denominator } = score;
  const magnitude = numerator < 0n ? -numerator : numerator;
  const units = (magnitude * 20_000n + denominator) / (2n * denominator);
  const sign = numerator < 0n && units !== 0n ? "-" : "";
  return `${sign}${units / 100n}.${String(units % 100n).padStart(2, "0")}%`;
}
