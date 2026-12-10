// The fraud team's settings: window sizes, the rule list and the alert threshold.
// You don't need to change this file. Tests also pass their own rules and thresholds.
import type { Rule } from "./types.ts";

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** The short window (10 minutes) and the long window (1 hour). */
export const SHORT_WINDOW = 10 * MINUTE;
export const LONG_WINDOW = HOUR;

/** How far the watermark trails the largest event time seen, by default. */
export const DEFAULT_LATENESS = 2 * MINUTE;

/** The rules, in order. A transaction's score is the sum of the weights of the rules that fire. */
export const RULES: Rule[] = [
  { id: "card-velocity-10m", feature: "cardCount10m", atLeast: 6, weight: 35 },
  { id: "card-spend-10m", feature: "cardSum10m", atLeast: 150_000, weight: 25 },
  { id: "card-spend-1h", feature: "cardSum1h", atLeast: 500_000, weight: 30 },
  { id: "card-merchants-1h", feature: "cardMerchants1h", atLeast: 6, weight: 25 },
  { id: "large-amount", feature: "amountCents", atLeast: 90_000, weight: 25 },
  { id: "merchant-burst-10m", feature: "merchantCount10m", atLeast: 5, weight: 15 },
];

/** A transaction whose score is at least this raises an alert. */
export const ALERT_THRESHOLD = 60;
