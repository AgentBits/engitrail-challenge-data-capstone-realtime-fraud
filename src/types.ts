// The shapes the fraud pipeline works with. You don't need to change this file.

/**
 * One card transaction. id is unique per transaction; a producer retry can send the same id again.
 * eventTime is when the card was used, in milliseconds (an integer). amountCents is integer cents.
 */
export type Txn = {
  id: string;
  card: string;
  merchant: string;
  amountCents: number;
  eventTime: number;
};

/** A record in the log: the transaction and its position (offset 0, 1, 2, ...). */
export type LogRecord = { offset: number; txn: Txn };

/** The names of the features a rule can test. amountCents is the transaction's own amount. */
export const FEATURE_NAMES = [
  "amountCents",
  "cardCount10m",
  "cardSum10m",
  "cardCount1h",
  "cardSum1h",
  "cardMerchants1h",
  "merchantCount10m",
  "merchantSum1h",
] as const;

export type FeatureName = (typeof FEATURE_NAMES)[number];

/** The features of one transaction, at its own event time. See the README for each one. */
export type Features = Record<FeatureName, number>;

/** A rule fires when features[feature] >= atLeast; then it adds its weight to the score. */
export type Rule = { id: string; feature: FeatureName; atLeast: number; weight: number };

/** A transaction that has been scored. alert is true when score >= the threshold. */
export type Scored = {
  txn: Txn;
  /** The transaction's own offset in the log. */
  offset: number;
  features: Features;
  score: number;
  /** The ids of the rules that fired, in rule-list order. */
  fired: string[];
  alert: boolean;
};

/** What the engine did with one record. */
export type Outcome = {
  status: "on-time" | "late" | "duplicate";
  /** The watermark after this record. */
  watermark: number;
  /** Every transaction this record made ready to score, ordered by eventTime, then id. */
  scored: Scored[];
};

/** The three points where the pipeline calls its hooks, in this order, for every batch. */
export type CrashPoint = "before-write" | "after-write" | "after-commit";

/** What the hooks are told about the batch in progress. */
export type BatchInfo = {
  /** 1 for this pipeline's first non-empty batch attempt, then 2, 3, ... (failed ones count). */
  batch: number;
  /** The committed offset the batch was read from. */
  fromOffset: number;
  records: LogRecord[];
};

/** Called at each crash point. Tests use it to inject crashes; it may throw. */
export type Hooks = { at(point: CrashPoint, info: BatchInfo): void };
