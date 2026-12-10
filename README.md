# EngiTrail data capstone: Real-time fraud signals

A practice challenge from the [EngiTrail](https://engitrail.com) data track. Level: **Expert**
(capstone). Interview type: **coding**.

## The problem

A card issuer's fraud team scores every card transaction as it streams in and raises an alert when a
card looks stolen. The first version had three problems. It counted features by the time a
transaction _arrived_, so a terminal that came back online after a network outage made a quiet card
look like a burst. After a crash it sent some alerts twice and lost others. And nobody could say if
the streaming numbers were right: finance's daily totals never matched the stream's.

Build the new pipeline. Transactions come from an append-only log (`src/log.ts`, like one Kafka
partition). Alerts, late transactions, daily totals and the pipeline's position live in SQLite
(`src/fraud-db.ts`, Node's built-in `node:sqlite`). It has four parts, built in four milestones:

| Milestone                   | Files                                                | What you build                                                      |
| --------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------- |
| **M1** Features             | `src/features.ts`, `src/engine.ts`                   | Event-time windows per card and merchant, a watermark, late events. |
| **M2** Rules and alerts     | `src/rules.ts`, `src/pipeline.ts`                    | Rule scoring, and a pipeline that writes alerts to the database.    |
| **M3** Exactly once, replay | `src/offsets.ts`, `src/pipeline.ts`, `src/replay.ts` | One transaction per batch, crash recovery, replay from any offset.  |
| **M4** Reconciliation       | `src/reconcile.ts`                                   | Compare the streaming daily totals with a batch recount of the log. |

The given files: `src/types.ts` (the shapes), `src/config.ts` (window sizes, the rule list and the
threshold), `src/log.ts`, `src/fraud-db.ts`, `src/crash.ts` (crash injection) and `src/generate.ts`
(a seeded generator of made-up transactions and a seeded shuffle for your own tests). `npm run demo`
runs a generated stream with a crash and a restart, and prints the alerts and a reconciliation.

A transaction is `{ id, card, merchant, amountCents, eventTime }`. `eventTime` is when the card was
used, an integer number of milliseconds. Money is integer cents.

### M1: features in event time (`features.ts`, `engine.ts`)

**`FeatureStore`** holds transactions and computes the features of a transaction `txn` at its own
event time `t`. The short window is `(t - SHORT_WINDOW, t]` (10 minutes) and the long one
`(t - LONG_WINDOW, t]` (1 hour): a transaction exactly 10 minutes earlier is **not** in the short
window, one at the same `t` is. `featuresFor(txn)` counts the transactions held (so `txn` itself
counts only if it was added) and returns:

| Feature            | What it is                                                       |
| ------------------ | ---------------------------------------------------------------- |
| `amountCents`      | `txn.amountCents` itself.                                        |
| `cardCount10m`     | Transactions of `txn.card` in the short window.                  |
| `cardSum10m`       | The sum of their `amountCents`.                                  |
| `cardCount1h`      | Transactions of `txn.card` in the long window.                   |
| `cardSum1h`        | The sum of their `amountCents`.                                  |
| `cardMerchants1h`  | How many different merchants `txn.card` used in the long window. |
| `merchantCount10m` | Transactions at `txn.merchant` (any card) in the short window.   |
| `merchantSum1h`    | The sum of `amountCents` at `txn.merchant` in the long window.   |

`evictThrough(time)` forgets every transaction with `eventTime <= time` and returns how many it
dropped; `size` is how many it holds.

**`FraudEngine`** is the in-memory streaming state. It is fed one log record at a time with
`process(record)`, which does these steps **in this order**:

1. **Check** the transaction: `id`, `card` and `merchant` non-empty strings, `eventTime` a safe
   integer, `amountCents` a positive safe integer. Otherwise throw a `RangeError` and change nothing.
2. **Duplicate:** if this `id` was seen before (a producer retry), return `status: "duplicate"`. It
   changes nothing at all, even if its other fields differ: the first copy wins.
3. Remember the id. **Late:** if `eventTime < watermark` (the watermark before this record), return
   `status: "late"`. A late transaction never enters the features and is never scored.
4. **On time:** add it to the `FeatureStore` and to the transactions waiting to be scored.
5. **Watermark** = `max(watermark, eventTime - allowedLateness)`. It starts at `-Infinity` and never
   moves back. Only on-time transactions move it.
6. **Score** every waiting transaction whose `eventTime < watermark`, ordered by `eventTime`, then
   `id` (plain string order). Its features come from the store at that moment. Each one is scored
   once and stops waiting.
7. **Evict** every transaction with `eventTime <= watermark - LONG_WINDOW` from the store.

It returns `{ status, watermark, scored }`, where `watermark` is the value after the record and
`scored` lists `{ txn, offset, features, score, fired, alert }` for every transaction step 6
scored (`offset` is that transaction's own offset). `retained` is the store's `size` and `pending`
the number of transactions still waiting.

Why wait for the watermark? Any transaction that arrives later with an earlier `eventTime` is late
and ignored, so when a transaction is scored, every on-time transaction in its windows is already
there. That is what makes the alerts **independent of arrival order**: shuffle a stream in which
nothing is late, and the same transactions get the same features, scores and alerts. Step 7 is safe
for the same reason: nothing that could still be scored looks back that far.

The options are `allowedLateness` (a non-negative safe integer, default `DEFAULT_LATENESS`),
`rules` (default `RULES`) and `threshold` (default `ALERT_THRESHOLD`). Bad options throw a
`RangeError` from the constructor.

### M2: rules and alerts (`rules.ts`, `pipeline.ts`)

A rule `{ id, feature, atLeast, weight }` **fires** when `features[feature] >= atLeast`.
`scoreTxn(features, rules)` returns the **score** (the sum of the weights of the rules that fire) and
**fired** (their ids, in rule-list order). A scored transaction is an **alert** when
`score >= threshold`. The team's list is `RULES` in `src/config.ts`, with `ALERT_THRESHOLD`; tests
pass their own lists too.

`validateRules(rules, threshold)` throws a `RangeError` unless there is at least one rule, every
`id` is a non-empty string and none repeats, every `feature` is one of `FEATURE_NAMES`, every
`atLeast` is a finite number, every `weight` is a positive safe integer, and `threshold` is a
positive safe integer.

**`FraudPipeline`** runs the engine over the log and writes to the database. For each record, by the
engine's outcome:

- `duplicate`: write nothing.
- otherwise (on time or late): add it to `daily_totals` for `(day, merchant)`, where
  `day = Math.floor(eventTime / DAY)`: `txns` + 1 and `amount_cents` + its amount.
- `late`: insert `late_txns (txn_id, txn_offset, event_time, watermark)`, the watermark being the
  one it was late for.
- every scored alert: insert `alerts (txn_id, card, merchant, event_time, amount_cents, score, rules,
txn_offset, emitted_offset)`, where `rules` is `fired` joined with `,`, `txn_offset` the alert's own
  offset and `emitted_offset` the offset of the record whose arrival scored it.

Scored transactions that aren't alerts aren't written.

### M3: exactly once, crashes and replay (`offsets.ts`, `pipeline.ts`, `replay.ts`)

The log delivers **at least once**: after a crash the pipeline reads some records again, and a
producer can append the same transaction twice. What must be exact is the **effect**: every alert
written once, every transaction counted once in the totals, whatever moment the process dies.

`readOffset(db, group)` returns the group's **next** offset to read (0 with no row).
`saveOffset(db, group, next)` stores it; it throws a `RangeError` for a value that isn't a
non-negative safe integer or is smaller than the saved one. Neither begins or commits a transaction.

**One batch, `consumeBatch()`:**

1. Read the committed offset from the database (never from memory).
2. **Make the engine's state match that offset.** The engine is in memory, so a new pipeline (after a
   restart) or one whose last batch failed doesn't have it. Then build a new engine and feed it the
   log from offset 0 up to the committed offset, **throwing its outputs away** (they were written
   already). The engine is deterministic, so this gives exactly the state the crashed process had at
   its last commit.
3. Read up to `batchSize` records (default 50) from the committed offset. If there are none, return
   `read: 0` with no transaction and no hooks.
4. Call `hooks.at("before-write", info)`. `info.batch` counts this pipeline's non-empty batch attempts
   from 1 (a failed one counts too); `info.fromOffset` is the committed offset.
5. `BEGIN`. Process each record through the engine and write its rows (M2), then `saveOffset` with
   the last record's offset + 1. Call `hooks.at("after-write", info)`, then `COMMIT`.
6. If anything throws inside the transaction (a hook, a bad transaction, the database): `ROLLBACK`,
   mark the engine's state as not matching the database (step 2 rebuilds it next time), and throw the
   error again. Nothing of the batch is kept and the offset stays where it was, so a bad transaction
   stops the pipeline at that batch until someone fixes it.
7. Call `hooks.at("after-commit", info)` and return
   `{ read, onTime, late, duplicates, alerts, nextOffset }` (`alerts` counts the alert rows written).

`run()` consumes batches until one reads nothing and returns the sums
`{ batches, read, onTime, late, duplicates, alerts }` (`batches` counts the non-empty ones).

A crash is a hook that throws. After one, the test calls `simulateRestart(db)` (it rolls back the
open transaction, as a dying process would) and starts a new `FraudPipeline` on the same database.
The final tables must be exactly those of a run with no crash.

**Replay.** `replayFrom(options, fromOffset)` opens a new empty database, saves `fromOffset` as the
group's committed offset (group `"replay"` unless given) and runs the pipeline to the end of the log.
Step 2 warms the engine up from the log before `fromOffset`, so its `alerts` are **exactly** the rows
of a full run whose `emitted_offset >= fromOffset`, for any `fromOffset` from 0 to
`log.endOffset()` (else a `RangeError`).

### M4: the daily reconciliation (`reconcile.ts`)

`reconcileDay(db, log, group, day)` checks the streaming totals for one day against a batch recount:

- **Stream side:** the `daily_totals` rows for `day`.
- **Batch side:** the log from offset 0 up to the group's committed offset (`upToOffset`), keeping
  only the first copy of each `id`, and only transactions whose `Math.floor(eventTime / DAY)` is
  `day`, counted and summed per merchant. Late transactions count: they are real money.

It returns `{ day, upToOffset, ok, differences }`. `differences` has one entry
`{ merchant, streamTxns, streamCents, batchTxns, batchCents }` for every merchant whose count or sum
differs (a side with no row counts as 0), ordered by merchant; `ok` is true when there are none. A
`day` that isn't a safe integer throws a `RangeError`. It only reads.

## Constraints

- Work in `src/features.ts`, `src/engine.ts`, `src/rules.ts`, `src/offsets.ts`, `src/pipeline.ts`,
  `src/replay.ts` and `src/reconcile.ts`. Don't change the given files, the schema or the exported
  names and types.
- Event time only: no real clock, timers or randomness. Everything depends only on the log, the
  options and the hooks.
- Keep the committed position in the database only, and commit it in the same transaction as the
  batch's writes.
- Use plain TypeScript and Node's built-in `node:sqlite`: no extra packages.
- Don't write answers in for particular values: EngiTrail checks the rules with other streams, rule
  lists and thresholds.

## Done means

- Features match a batch recount over the on-time transactions, at the window boundaries too.
- Duplicates change nothing; late transactions are recorded and counted in the totals but never
  scored or used in features; transactions are scored once the watermark passes them, in order.
- Seeded shuffles of a stream with no late transactions give the same alerts.
- A crash at any of the three hook points, then a restart, ends with exactly the tables of a clean
  run; a failed batch keeps nothing; replay from any offset gives the same alerts.
- The reconciliation is clean after any run and reports every injected drift per merchant.
- The starter tests and the template's own tests pass, and `npm run typecheck` is clean.

## Getting started

New to this? You need [Node.js](https://nodejs.org) 22.18 or newer. Then:

```sh
npm ci
npm test            # the starter tests fail until you build the pipeline
npm run typecheck
npm run demo        # a generated stream, a crash, a restart, the alerts and a reconciliation
```

Build it milestone by milestone: each starter test is named after the milestone it checks.

1. On GitHub, click **Use this template** to make your own copy of this repository.
2. In EngiTrail, open the challenge and connect your copy.
3. Plan your approach on the challenge's Plan board, then build it on the branch EngiTrail
   creates and open a pull request.

When you submit, EngiTrail runs these tests plus extra checks of the same rules on the commit you
submit. Their code isn't shown, so build to the rules above rather than to the tests.
