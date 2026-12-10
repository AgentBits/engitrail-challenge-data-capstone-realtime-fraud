// Try it by hand: npm run demo
import { DAY } from "./config.ts";
import { crashAt, SimulatedCrash } from "./crash.ts";
import { dump, openFraudDb, simulateRestart } from "./fraud-db.ts";
import { generateTxns } from "./generate.ts";
import { logOf } from "./log.ts";
import { FraudPipeline } from "./pipeline.ts";
import { reconcileDay } from "./reconcile.ts";

const txns = generateTxns({ seed: 7, count: 300 });
// The stream ends here, so a last transaction far in the future moves the watermark past the rest.
txns.push({ id: "end", card: "card-x", merchant: "m-x", amountCents: 100, eventTime: DAY - 1 });
const log = logOf(txns);
const db = openFraudDb();
try {
  new FraudPipeline({
    log,
    db,
    group: "fraud",
    batchSize: 40,
    hooks: crashAt("after-write", 3),
  }).run();
} catch (error) {
  if (!(error instanceof SimulatedCrash)) throw error;
  console.log(error.message);
}
console.log(
  new FraudPipeline({ log, db: simulateRestart(db), group: "fraud", batchSize: 40 }).run(),
);
console.table(dump(db, "alerts").slice(0, 15));
console.table(dump(db, "daily_totals"));
console.log(reconcileDay(db, log, "fraud", 0));
