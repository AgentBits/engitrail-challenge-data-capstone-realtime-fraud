// M4. The daily reconciliation: streaming totals against a batch recount from the raw log.
import type { DatabaseSync } from "node:sqlite";
import type { TxnLog } from "./log.ts";

export type Difference = {
  merchant: string;
  streamTxns: number;
  streamCents: number;
  batchTxns: number;
  batchCents: number;
};

export type Reconciliation = {
  day: number;
  /** The group's committed offset: the batch side counts the log before it. */
  upToOffset: number;
  ok: boolean;
  /** One entry per merchant whose totals differ, ordered by merchant. */
  differences: Difference[];
};

/** Compares the group's daily_totals for day with a recount from the log. See the README. */
export function reconcileDay(
  db: DatabaseSync,
  log: TxnLog,
  group: string,
  day: number,
): Reconciliation {
  throw new Error("reconcileDay isn't built yet");
}
