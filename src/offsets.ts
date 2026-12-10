// M3. The pipeline's committed position in the log, kept in the consumer_offsets table.
import type { DatabaseSync } from "node:sqlite";

/** The next offset to read for the group: 0 if nothing has been committed yet. */
export function readOffset(db: DatabaseSync, group: string): number {
  throw new Error("readOffset isn't built yet");
}

/**
 * Saves the next offset to read for the group. It must be a non-negative safe integer and never
 * smaller than the saved one, else a RangeError. Doesn't begin or commit a transaction itself.
 */
export function saveOffset(db: DatabaseSync, group: string, nextOffset: number): void {
  throw new Error("saveOffset isn't built yet");
}
