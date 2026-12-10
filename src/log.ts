// An in-memory append-only log of transactions, like one Kafka partition.
// You don't need to change this file.
import type { LogRecord, Txn } from "./types.ts";

export class TxnLog {
  readonly #records: LogRecord[] = [];
  /** Every read, in order, so tests can see what was read. */
  readonly reads: { from: number; count: number }[] = [];

  /** Appends a transaction and returns its offset (0, 1, 2, ...). */
  append(txn: Txn): number {
    this.#records.push({ offset: this.#records.length, txn: { ...txn } });
    return this.#records.length - 1;
  }

  /** Up to max records, starting at offset from. */
  read(from: number, max: number): LogRecord[] {
    if (!Number.isSafeInteger(from) || from < 0) throw new RangeError(`bad offset ${from}`);
    if (!Number.isSafeInteger(max) || max < 0) throw new RangeError(`bad max ${max}`);
    const out = this.#records.slice(from, from + max).map((r) => ({ ...r, txn: { ...r.txn } }));
    this.reads.push({ from, count: out.length });
    return out;
  }

  /** The offset the next appended record will get: the number of records. */
  endOffset(): number {
    return this.#records.length;
  }
}

/** A log holding these transactions, in this order. */
export function logOf(txns: readonly Txn[]): TxnLog {
  const log = new TxnLog();
  for (const t of txns) log.append(t);
  return log;
}
