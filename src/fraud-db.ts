// The sink: a SQLite database (node:sqlite, in memory). You don't need to change this file.
import { DatabaseSync } from "node:sqlite";

export const FRAUD_SCHEMA = `
CREATE TABLE alerts (
  txn_id         TEXT PRIMARY KEY,
  card           TEXT NOT NULL,
  merchant       TEXT NOT NULL,
  event_time     INTEGER NOT NULL,
  amount_cents   INTEGER NOT NULL,
  score          INTEGER NOT NULL,
  rules          TEXT NOT NULL,
  txn_offset     INTEGER NOT NULL,
  emitted_offset INTEGER NOT NULL
) STRICT;
CREATE TABLE late_txns (
  txn_id     TEXT PRIMARY KEY,
  txn_offset INTEGER NOT NULL,
  event_time INTEGER NOT NULL,
  watermark  INTEGER NOT NULL
) STRICT;
CREATE TABLE daily_totals (
  day          INTEGER NOT NULL,
  merchant     TEXT NOT NULL,
  txns         INTEGER NOT NULL,
  amount_cents INTEGER NOT NULL,
  PRIMARY KEY (day, merchant)
) STRICT;
CREATE TABLE consumer_offsets (
  consumer_group TEXT PRIMARY KEY,
  next_offset    INTEGER NOT NULL
) STRICT;
`;

/** An empty fraud database in memory. */
export function openFraudDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(FRAUD_SCHEMA);
  return db;
}

/**
 * What the database does when the pipeline process dies: work that wasn't committed is gone.
 * Call it after a crash, then start a new FraudPipeline on the same database.
 */
export function simulateRestart(db: DatabaseSync): DatabaseSync {
  if (db.isTransaction) db.exec("ROLLBACK");
  return db;
}

export type Row = Record<string, string | number | null>;

/** Every row of a table as plain objects, ordered by its first two columns. Handy in tests. */
export function dump(db: DatabaseSync, table: string): Row[] {
  return db
    .prepare(`SELECT * FROM ${table} ORDER BY 1, 2`)
    .all()
    .map((row) => ({ ...row }) as Row);
}
