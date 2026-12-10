import { expect, it } from "vitest";
import { ALERT_THRESHOLD, RULES } from "../src/config";
import { crashAt, SimulatedCrash } from "../src/crash";
import { dump, openFraudDb, simulateRestart } from "../src/fraud-db";
import { generateTxns, seededShuffle } from "../src/generate";
import { logOf, TxnLog } from "../src/log";
import { FEATURE_NAMES } from "../src/types";

it("the log keeps offsets and reads from an offset", () => {
  const log = new TxnLog();
  const t = { id: "a", card: "c", merchant: "m", amountCents: 1, eventTime: 0 };
  expect(log.append(t)).toBe(0);
  expect(log.append({ ...t, id: "b" })).toBe(1);
  expect(log.read(1, 10)).toEqual([{ offset: 1, txn: { ...t, id: "b" } }]);
  expect(log.endOffset()).toBe(2);
  expect(() => log.read(-1, 1)).toThrow(RangeError);
  expect(logOf([t]).endOffset()).toBe(1);
});

it("the database starts empty and a restart drops uncommitted work", () => {
  const db = openFraudDb();
  for (const table of ["alerts", "late_txns", "daily_totals", "consumer_offsets"])
    expect(dump(db, table)).toEqual([]);
  db.exec("BEGIN");
  db.exec("INSERT INTO daily_totals VALUES (0, 'm', 1, 5)");
  simulateRestart(db);
  expect(dump(db, "daily_totals")).toEqual([]);
  const hooks = crashAt("after-write", 2);
  const info = { batch: 2, fromOffset: 0, records: [] };
  expect(() => hooks.at("after-write", info)).toThrow(SimulatedCrash);
  expect(() => hooks.at("after-write", { ...info, batch: 1 })).not.toThrow();
});

it("the generator and the shuffle are deterministic, and the rules name real features", () => {
  const a = generateTxns({ seed: 3, count: 50 });
  expect(generateTxns({ seed: 3, count: 50 })).toEqual(a);
  expect(new Set(a.map((t) => t.id)).size).toBe(50);
  expect(a.every((t) => Number.isSafeInteger(t.amountCents) && t.amountCents > 0)).toBe(true);
  expect(seededShuffle(a, 1)).toEqual(seededShuffle(a, 1));
  for (const r of RULES) expect(FEATURE_NAMES).toContain(r.feature);
  expect(ALERT_THRESHOLD).toBeGreaterThan(0);
});
