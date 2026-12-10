// M2 and M3. The pipeline: reads the log batch by batch, runs the engine and writes alerts, late
// transactions, daily totals and the offset in one transaction.
import type { DatabaseSync } from "node:sqlite";
import { FraudEngine, type EngineOptions } from "./engine.ts";
import type { TxnLog } from "./log.ts";
import { readOffset, saveOffset } from "./offsets.ts";
import type { Hooks } from "./types.ts";

export type PipelineOptions = EngineOptions & {
  log: TxnLog;
  db: DatabaseSync;
  group: string;
  /** Records per batch (and per transaction). Default 50. */
  batchSize?: number;
  hooks?: Hooks;
};

export type BatchResult = {
  read: number;
  onTime: number;
  late: number;
  duplicates: number;
  /** Alert rows written by this batch. */
  alerts: number;
  /** The committed next offset after this batch. */
  nextOffset: number;
};

export type RunStats = {
  batches: number;
  read: number;
  onTime: number;
  late: number;
  duplicates: number;
  alerts: number;
};

export class FraudPipeline {
  /** Validates the options (batchSize and the engine's options): a RangeError if they're wrong. */
  constructor(options: PipelineOptions) {
    void FraudEngine;
    void readOffset;
    void saveOffset;
    throw new Error("FraudPipeline isn't built yet");
  }

  /** Reads one batch from the committed offset and commits it. See the README. */
  consumeBatch(): BatchResult {
    throw new Error("FraudPipeline.consumeBatch isn't built yet");
  }

  /** Consumes batches until one reads nothing. */
  run(): RunStats {
    throw new Error("FraudPipeline.run isn't built yet");
  }
}
