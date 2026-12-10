// M2. Rule scoring: each rule that fires adds its weight to the score.
import type { Features, Rule } from "./types.ts";

/**
 * Throws a RangeError unless: there is at least one rule; every id is a non-empty string and no two
 * are the same; every feature is one of FEATURE_NAMES; every atLeast is a finite number; every
 * weight is a positive safe integer; and threshold is a positive safe integer.
 */
export function validateRules(rules: readonly Rule[], threshold: number): void {
  throw new Error("validateRules isn't built yet");
}

/** The score (sum of the weights of the rules that fire) and the fired ids, in rule order. */
export function scoreTxn(
  features: Features,
  rules: readonly Rule[],
): { score: number; fired: string[] } {
  throw new Error("scoreTxn isn't built yet");
}
