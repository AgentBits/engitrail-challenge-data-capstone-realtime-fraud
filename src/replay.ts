// M3. Replay: run the pipeline again from any offset, into a fresh database.
import type { DatabaseSync } from "node:sqlite";
import type { EngineOptions } from "./engine.ts";
import type { TxnLog } from "./log.ts";

export type ReplayOptions = EngineOptions & {
  log: TxnLog;
  /** Default "replay". */
  group?: string;
  batchSize?: number;
};

/**
 * Runs the pipeline over the log from fromOffset to the end, into a new empty database, and returns
 * it. fromOffset must be a safe integer from 0 to log.endOffset(), else a RangeError.
 */
export function replayFrom(options: ReplayOptions, fromOffset: number): DatabaseSync {
  throw new Error("replayFrom isn't built yet");
}
