// M1. Windowed features per card and per merchant, in event time.
import { LONG_WINDOW, SHORT_WINDOW } from "./config.ts";
import type { Features, Txn } from "./types.ts";

export class FeatureStore {
  /** Adds a transaction to its card's and its merchant's history. */
  add(txn: Txn): void {
    void LONG_WINDOW;
    void SHORT_WINDOW;
    throw new Error("FeatureStore.add isn't built yet");
  }

  /**
   * The features of txn at its own event time t, from the transactions held (txn itself counts only
   * if it was added). The short window is (t - SHORT_WINDOW, t] and the long one (t - LONG_WINDOW, t].
   */
  featuresFor(txn: Txn): Features {
    throw new Error("FeatureStore.featuresFor isn't built yet");
  }

  /** Forgets every transaction with eventTime <= time and returns how many it dropped. */
  evictThrough(time: number): number {
    throw new Error("FeatureStore.evictThrough isn't built yet");
  }

  /** How many transactions it holds. */
  get size(): number {
    throw new Error("FeatureStore.size isn't built yet");
  }
}
