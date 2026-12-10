// Made-up card transactions for the demo and your own tests. You don't need to change this file.
import { MINUTE } from "./config.ts";
import type { Txn } from "./types.ts";

/** A small deterministic random number generator (mulberry32): the same seed, the same numbers. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A shuffled copy of items (Fisher-Yates), the same order for the same seed. */
export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const random = seededRandom(seed);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export type GenerateOptions = {
  seed: number;
  /** How many distinct transactions. */
  count: number;
  /** Default 30. */
  cards?: number;
  /** Default 40. */
  merchants?: number;
  /** The first event time (ms). Default 0. */
  start?: number;
  /** The average gap between event times (ms). Default 30 seconds. */
  meanGapMs?: number;
  /** Each transaction reaches the log up to this long after it happened (ms). Default 3 minutes. */
  maxDelayMs?: number;
  /** The share of transactions a producer sends twice (0 to 1). Default 0.05. */
  retryRate?: number;
};

/**
 * A stream of made-up transactions in arrival order: event times grow by random gaps, each one
 * arrives after a random delay (so the stream is out of order and some events are late), and a few
 * are sent twice by a retrying producer. The same options always give the same stream.
 */
export function generateTxns(options: GenerateOptions): Txn[] {
  const random = seededRandom(options.seed);
  const cards = options.cards ?? 30;
  const merchants = options.merchants ?? 40;
  const meanGap = options.meanGapMs ?? 30_000;
  const maxDelay = options.maxDelayMs ?? 3 * MINUTE;
  const retryRate = options.retryRate ?? 0.05;
  const arrivals: { at: number; seq: number; txn: Txn }[] = [];
  let time = options.start ?? 0;
  for (let i = 0; i < options.count; i++) {
    time += Math.floor(random() * 2 * meanGap);
    const hot = random() < 0.15; // one card and two merchants are much busier than the rest
    const txn: Txn = {
      id: `t${options.seed}-${i}`,
      card: `card-${hot ? 0 : Math.floor(random() * cards)}`,
      merchant: `m-${hot ? Math.floor(random() * 2) : Math.floor(random() * merchants)}`,
      amountCents: 100 + Math.floor(random() ** 3 * 100_000),
      eventTime: time,
    };
    const at = time + Math.floor(random() * maxDelay);
    arrivals.push({ at, seq: arrivals.length, txn });
    if (random() < retryRate)
      arrivals.push({ at: at + Math.floor(random() * maxDelay), seq: arrivals.length, txn });
  }
  arrivals.sort((a, b) => a.at - b.at || a.seq - b.seq);
  return arrivals.map((a) => ({ ...a.txn }));
}
