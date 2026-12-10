// Crash injection for tests. You don't need to change this file.
import type { CrashPoint, Hooks } from "./types.ts";

/** The error a simulated crash throws. */
export class SimulatedCrash extends Error {
  constructor(point: CrashPoint, batch: number) {
    super(`simulated crash at ${point} of batch ${batch}`);
    this.name = "SimulatedCrash";
  }
}

/** Hooks that crash once, at the given point of the pipeline's given batch (1-based). */
export function crashAt(point: CrashPoint, batch: number): Hooks {
  return {
    at(p, info) {
      if (p === point && info.batch === batch) throw new SimulatedCrash(p, info.batch);
    },
  };
}
