import { expect, it } from "vitest";
import { MINUTE } from "../../../src/config";
import { crashAt, SimulatedCrash } from "../../../src/crash";
import { FeatureStore } from "../../../src/features";
import { dump, openFraudDb, simulateRestart } from "../../../src/fraud-db";
import { generateTxns } from "../../../src/generate";
import { logOf } from "../../../src/log";
import { FraudPipeline } from "../../../src/pipeline";
import { reconcileDay } from "../../../src/reconcile";
import type { Rule, Txn } from "../../../src/types";

const txn = (
  id: string,
  card: string,
  merchant: string,
  amountCents: number,
  min: number,
): Txn => ({
  id,
  card,
  merchant,
  amountCents,
  eventTime: min * MINUTE,
});

it("M1: features count the last 10 minutes and the last hour, per card and per merchant", () => {
  const store = new FeatureStore();
  store.add(txn("a", "c1", "m1", 1_000, 0)); // exactly an hour before: outside (t - 1h, t]
  store.add(txn("b", "c1", "m2", 2_000, 20));
  store.add(txn("c", "c1", "m3", 3_000, 52));
  store.add(txn("d", "c2", "m1", 4_000, 55));
  const now = txn("e", "c1", "m1", 5_000, 60);
  store.add(now);
  expect(store.featuresFor(now)).toEqual({
    amountCents: 5_000,
    cardCount10m: 2,
    cardSum10m: 8_000,
    cardCount1h: 3,
    cardSum1h: 10_000,
    cardMerchants1h: 3,
    merchantCount10m: 2,
    merchantSum1h: 9_000,
  });
});

it("M2: an alert is written once the watermark passes the transaction and its score is high", () => {
  const rules: Rule[] = [
    { id: "busy-card", feature: "cardCount10m", atLeast: 3, weight: 40 },
    { id: "big", feature: "amountCents", atLeast: 50_000, weight: 30 },
  ];
  const log = logOf([
    txn("t1", "c1", "m1", 1_000, 1),
    txn("t2", "c1", "m2", 60_000, 2),
    txn("t3", "c1", "m3", 70_000, 3),
    txn("t4", "c2", "m1", 1_000, 4),
    txn("t5", "c2", "m1", 1_000, 10),
  ]);
  const db = openFraudDb();
  const options = { log, db, group: "fraud", rules, threshold: 50, allowedLateness: 2 * MINUTE };
  const stats = new FraudPipeline(options).run();
  expect(stats).toEqual({ batches: 1, read: 5, onTime: 5, late: 0, duplicates: 0, alerts: 1 });
  // The watermark ends at minute 8, so t5 (minute 10) waits. t2 is big but scores only 30; t3 is
  // the card's third in 10 minutes and big: 40 + 30 = 70. It was emitted when t5 (offset 4) came.
  expect(dump(db, "alerts")).toEqual([
    {
      txn_id: "t3",
      card: "c1",
      merchant: "m3",
      event_time: 3 * MINUTE,
      amount_cents: 70_000,
      score: 70,
      rules: "busy-card,big",
      txn_offset: 2,
      emitted_offset: 4,
    },
  ]);
  expect(dump(db, "consumer_offsets")).toEqual([{ consumer_group: "fraud", next_offset: 5 }]);
});

it("M3: a crash after the write and a restart give the same tables as a clean run", () => {
  const txns = generateTxns({ seed: 11, count: 120 });
  const clean = openFraudDb();
  new FraudPipeline({ log: logOf(txns), db: clean, group: "g", batchSize: 15 }).run();
  const log = logOf(txns);
  const db = openFraudDb();
  const crashing = new FraudPipeline({
    log,
    db,
    group: "g",
    batchSize: 15,
    hooks: crashAt("after-write", 3),
  });
  expect(() => crashing.run()).toThrow(SimulatedCrash);
  new FraudPipeline({ log, db: simulateRestart(db), group: "g", batchSize: 15 }).run();
  for (const table of ["alerts", "late_txns", "daily_totals", "consumer_offsets"])
    expect(dump(db, table)).toEqual(dump(clean, table));
});

it("M4: the reconciliation finds a daily total that drifted", () => {
  const log = logOf([txn("a", "c1", "m1", 1_000, 1), txn("b", "c2", "m2", 2_000, 2)]);
  const db = openFraudDb();
  new FraudPipeline({ log, db, group: "fraud" }).run();
  expect(reconcileDay(db, log, "fraud", 0)).toEqual({
    day: 0,
    upToOffset: 2,
    ok: true,
    differences: [],
  });
  db.exec("UPDATE daily_totals SET amount_cents = amount_cents + 1 WHERE merchant = 'm2'");
  expect(reconcileDay(db, log, "fraud", 0).differences).toEqual([
    { merchant: "m2", streamTxns: 1, streamCents: 2_001, batchTxns: 1, batchCents: 2_000 },
  ]);
});
