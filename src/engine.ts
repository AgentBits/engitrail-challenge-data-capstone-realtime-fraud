// M1 and M2. The streaming engine: dedupe, watermark, late events, features and scoring, in memory.
import { FeatureStore } from "./features.ts";
import { scoreTxn, validateRules } from "./rules.ts";
import type { LogRecord, Outcome, Rule } from "./types.ts";

export type EngineOptions = {
  /** How far the watermark trails the largest on-time event time. Default DEFAULT_LATENESS. */
  allowedLateness?: number;
  /** Default RULES. */
  rules?: readonly Rule[];
  /** Default ALERT_THRESHOLD. */
  threshold?: number;
};

export class FraudEngine {
  /** Validates the options: a RangeError for bad lateness, rules or threshold. */
  constructor(options: EngineOptions = {}) {
    void FeatureStore;
    void scoreTxn;
    void validateRules;
    throw new Error("FraudEngine isn't built yet");
  }

  /** -Infinity before the first on-time transaction. */
  get watermark(): number {
    throw new Error("FraudEngine.watermark isn't built yet");
  }

  /** How many transactions the feature store holds. */
  get retained(): number {
    throw new Error("FraudEngine.retained isn't built yet");
  }

  /** How many on-time transactions are waiting for the watermark to pass them. */
  get pending(): number {
    throw new Error("FraudEngine.pending isn't built yet");
  }

  /** Takes one record from the log. See the README for the steps, in order. */
  process(record: LogRecord): Outcome {
    throw new Error("FraudEngine.process isn't built yet");
  }
}
