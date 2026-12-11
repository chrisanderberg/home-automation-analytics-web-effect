import { Schema } from "effect";
import { Identifier } from "./definitions.ts";

const evidenceDimensions = {
  model: Identifier,
  condition: Identifier,
  variant: Identifier,
};

const counters = {
  acceptable_holding_ms: Schema.BigInt,
  unacceptable_holding_ms: Schema.BigInt,
  acceptable_to_unacceptable_transitions: Schema.BigInt,
  unacceptable_to_acceptable_transitions: Schema.BigInt,
};

const CounterSchema = Schema.Struct(counters);
export type EvidenceCounters = typeof CounterSchema.Type;
export const counterFields = Object.keys(counters) as (keyof typeof counters)[];
export const dimensionFields = Object.keys(evidenceDimensions) as (keyof typeof evidenceDimensions)[];
export const evidenceFields = [...dimensionFields, ...counterFields];

export const Evidence = Schema.Struct({ ...evidenceDimensions, ...counters });
export type EvidenceRow = typeof Evidence.Type;
