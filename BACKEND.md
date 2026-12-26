# Telemetry backend

## Desktop

The existing desktop shortcut opens the local production app. Closing the last tab releases the server after eight seconds. A refresh can reconnect during that interval. A launch that never connects expires after a minute. The tab connection is an EventSource in instrumentation-client.ts. It carries no history or identifiers.

The launcher reuses a running server. Close all tabs before rebuilding. A fresh start after a source change builds once if necessary. Run `npm run build` ahead of time for the quickest start. For manual sessions, `npm start` stays up until `npm run stop`. Development stays separate on port 4311 with trial data.

## UI integration

No component changes are required for the new call text. All file operations are local. Exports are unencrypted and can contain sensitive answers.

| Operation | Request | Behaviour |
|---|---|---|
| Download | GET /api/export?format=json | Full portable snapshot including archived theories, original calls and corrections |
| Download | GET /api/export?format=sqlite | Verified SQLite backup |
| Download | GET /api/export?format=csv | Spreadsheet view of recorded answers and associated calls |
| Preview | POST /api/import?format=json, sqlite or csv | Send the original file as the raw body, not multipart. Limit 32 MiB |
| Confirm | Same POST, same file, with X-Telemetry-Preview header | Set header to the preview field from the response. Require a separate explicit user action |

Preview returns `mode`, `before`, `after`, `preview` and `applied`. The counts include theories, answers and calls. CSV adds `merge.added`, `merge.duplicates` and `merge.conflicts` (one-based row numbers including the header). Block confirmation if any conflicts remain. Show the server's `error` on rejection. A changed file or database needs a new preview.

**Replace** restores the entire dataset from the current JSON or SQLite schema. Show the before and after counts, with explicit replacement wording. A verified before-import backup is stored locally before changes. After successful replacement navigate to a fresh home page and reload other open tabs to clear stale forms.

**Merge** adds past answers to existing questions. The first six CSV columns are required in this order.

```csv
day,theory_id,entry,question_id,question,value
2026-01-01,,,1,Exercise,25
,2,1,3,Passed,1
```

Use the actual question IDs and names from a CSV export. Daily entries use YYYY-MM-DD before today. Separate events use a theory ID and positive entry number. Yes/no is 1/0. Pick-one uses the zero-based option number. Existing values must match. An outstanding prediction cannot be graded by an import. Extra prediction columns are for analysis only. Use JSON to move to an empty installation.

## Discoveries

- `targetPage(...).summary` contains count, stage (empty, early or tracking), recent observations, an optional numeric best, and the latest three missed calls with at least 75% confidence. Stage describes entry count, never statistical certainty.
- `targetPage(...).found`, `.shifts` and `.record` carry supported links, changes over time and results against the usual guess. Keep same-day associations distinct from forecasts.
- `POST /api/what-if` keeps the existing payload and adds `baseline` to each returned call. It includes claim, sure and source (saved or estimate). Compare confidence directly only when both claims describe the same event. A changed threshold or option is a different prediction.

## Checks

Run `npm run typecheck`, `npm test` and `npm run build`. No lint script is configured. After a current build, `node --test scripts/desktop.test.mjs` exercises the production lifecycle and transfer API on a disposable database and separate port.

`node scripts/benchmark.ts 900` runs synthetic histories with a repeatable seed range. Accuracy and usual use the same lines. Brier is the mean squared error of the stated probability of each actual claim. A lower score is better. False links count users who ever saw the designated noise clue promoted. Detection day is the median among detections. Recovery counts days to the first right call after a binary switch. These simulations cannot measure personal outcomes or whether seeing the call changes behaviour.

## Engine 5 evaluation

These are synthetic comparisons using the same generated users, with the pre-change engine as the baseline. Seed 900 was used for comparison during development, so it is not an independent estimate of future performance.

| Scenario | Version 4 | Version 5 | What to take from it |
|---|---|---|---|
| Random binary, 2,980 calls | 54.72% confident, Brier 0.2546 | 53.43% confident, Brier 0.2535 | Both got 50.40% right. Some overconfidence remains. |
| Weekday rule | Brier 0.0480 | Brier 0.0484 | Both got 95.17% right. Caution slightly hurt calibration here. |
| Reversing numeric clue | 72.58% right, Brier 0.1967 | 72.68% right, Brier 0.1953 | A small gain overall hides a difficult transition. |
| First seven days | 63.83% right | 63.83% right | Guessing usual got 62.42%. Early observations should stick to facts. |
| Missing days | 79.18% right | 79.18% right | The designated noise clue became a link for one of 20 users. |
| Periodic extreme values | 84.90% right | 84.90% right | Usual scored 85.60%. A high raw hit rate alone says little. |

The separate change test uses 80 histories with a reversal after 100 days. During the first 25 days after the change, accuracy rose from 50.9% to 52.1%, still below the usual 60.6% on the new lines. Confidence averaged 71.2%. By days 60 to 100 it reached 79.0% accuracy. These windows matter more than just quoting the full-history average.

## Engine 6 evaluation

The prediction model now limits the influence of extreme numeric inputs using up to 48 recent raw values. The first few entries offer little evidence for distinguishing a spike from a normal value. The engine checks them again after four and eight results. Actual scores, saved calls and recorded answers stay unchanged. Link and shift estimates also use bounded inputs.

A sequence of unusually large misses reduces confidence. Repeated evidence can cause a model to relearn from up to 16 recent observations. A single error cannot cause this. An internal restart is not a public claim that a habit changed. The existing shift tests still govern public notices.

Run `node scripts/benchmark-changes.ts 5600` for the separate comparison on 50 synthetic users per scenario. Initial evaluation used seeds 2000–2049. The following results use seeds 5600–5649. The 25-call window begins with the first changed result.

| Scenario and measure | Engine 5 | Engine 6 |
|---|---:|---:|
| Numeric link reverses, hit rate | 51.2% | 63.7% |
| Same reversal, average confidence | 71.2% | 68.2% |
| Same reversal, Brier score | 0.2912 | 0.2405 |
| Stable routine, hit rate | 78.2% | 78.0% |
| Upward step of 40, mean absolute line distance | 30.26 | 16.53 |
| Downward step of 40, mean absolute line distance | 28.92 | 16.29 |
| One million-unit spike, next 25 lines more than 50 units away | 1,250 of 1,250 | 0 of 1,250 |
| Binary or three-option switch, consecutive initial misses | 4 | 3 |

Distance measures how far the chosen line is from the simulated centre before rounding and truncation. It catches trivially easy calls far outside the normal range. It is not a point forecast error. For example, the old engine got 99.3% of the calls right after a spike by picking lines around 50,000 units away. The new engine got 79.0% right with an average distance of 9.16 units.

### Further work in priority order

1. The usual guess still got 66.8% on the new reversal lines. Check longer and more gradual transitions before increasing sensitivity.
2. There were no restarts in 50 steady numeric histories, but two restarts across 50 stationary rare-event histories. Test more intermittent routines and real users before interpreting a restart as a change.
3. Evaluate real usage for a month. Separate calls that change behaviour from predictions made without intervention. No personal history was used for the simulations.
4. For larger datasets, profile shift detection and the synchronous file transfer path. The upload ceiling is 32 MiB. Previews hold both snapshots in memory. Larger transfers would benefit from staging off the request thread.
5. Keep an occasional export off the laptop. Local backups help with accidental changes but share the same disk.