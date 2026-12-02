# Save a print when it starts

Bambuddy's changelog holds a run of bug reports with one cause: a print that existed only in memory. A restart of the app during a print lost the start time. A printer that was off for a day made the next report close the old print with a duration of a whole day. A finished print that ended while the app was down never reached the history at all.

With this feature, spooled writes a print down the moment the printer announces it, and finishes the same record when the print ends. A restart in the middle of the hook-coupon plate changes nothing the owner can see. The plate keeps its start, its queue entry, its four spool choices and its progress.

spooled stores a print once the printer announces it, and settles its end in a second step that survives a restart. [Running prints](../../data-model-phase-2.md#running-prints) owns the rules as built. [As built](#as-built) lists where they differ from this proposal.

**Status.** built, except the parts under [As built](#as-built) · **Owns.** the running print record, and what happens to it after an outage · **Needs.** the printer connection · **Size.** medium

## As built

- The running record is a table of its own, `running_print`, not a running row among the print jobs. The job is recorded from the record and the record removed in one transaction, so one print gives one job. No list or total can count a table it does not read.
- A job has no "end not seen" result, so such a print is stored as `failed` with a review note.
- A print that ended during an outage counts no minutes and asks for review.
- A print first seen already finished records nothing, as before. The printer repeats a finish to every new connection, so a job made from one could repeat a print already recorded.
- A record is resumed on the printer's task id or start time, by the rules under [ids of a run](../../data-model-phase-2.md#ids-of-a-run). The plate name and the progress only tell prints apart. A print with neither a task id nor a start time is closed as "end not seen" after any restart. A print that holds only the previous print's id is closed the same way when the restart shows its own.
- A print first seen preparing is timed from that moment when the printer gives no start time of its own.
- The layer, the queue entry and the faults shown before the print are not stored.
- The notice after an hour without a stored record is not built.
- Nobody has checked this on the real X2D.

## Decision

Proposal: one stored row per print, created when the printer first reports a running or paused print with a plate name, and completed in place when the print ends. A running row counts in no statistics, no cost and no stock. The same row becomes the finished print, so nothing is copied and nothing can be saved twice.

The row holds what is known at the start and cannot be learned later:

- the start time, or "unknown" when the printer does not give one
- the plate name, the printer's own job identifier, the two nozzles and the build plate
- the queue entry the print matched, if any
- which spool sat in which slot at that moment
- the slot mapping the printer reported for this print
- where the sliced file was found
- the faults the printer already showed before the print, so [failure reasons](failure-reasons.md) can ignore them
- what was read of the plate's grams, or why the plate was not trusted
- the last progress and layer, saved about once a minute (the interval is a proposal)

The end of a print stores its end facts first. Settling the grams is a second step that is retried and survives a restart, as one of the [events and actions](events-and-actions.md). When the retries run out, the print is flagged for review instead of only logged.

## Behaviour

1. The owner starts the hook-coupon plate in Bambu Studio. The printer reports a running print.
2. spooled stores the row. The print screen shows "printing" with the plate name, as it does today.
3. Every minute or so the row's progress and layer are updated.
4. The server restarts. The tracker reads the stored row and carries on. The owner sees no gap.
5. The print ends. spooled stores the end time, the result and the printer's error, then settles grams and queue as today.
6. The finished print appears in the list. There is no second row and no duplicate.

## Edge cases

| Situation | What happens |
|---|---|
| spooled restarts and the printer still reports the same job as running | The stored row is resumed. Start time and spool choices are kept |
| spooled was down when the print ended and the printer still reports the same job as finished | The row is closed as finished with the end time "unknown", because Bambuddy's lesson is that an invented end time becomes print time. No minutes are counted. The grams come from the sliced file as for any success |
| The same, but the printer reports the job as failed | Closed as failed with the end time "unknown". The share of filament is the linear share of the last saved progress, flagged as an estimate |
| The printer is idle, or shows another job | The row is closed as "end not seen" and flagged for review. No minutes, no grams charged, no queue change. The owner decides |
| The printer reports a finished print before spooled saw it start | A row is created and closed at once with the start unknown, as today, but flagged for review |
| A report arrives twice, or the printer repeats the end | The printer's job identifier is already on the row, so the second report changes nothing |
| The printer reports no job identifier, as the X2D may for Studio prints | Not seen on our X2D. The row is matched by plate name and start time instead. If those disagree, spooled closes the old row as "end not seen" and opens a new one, never merging two prints |
| Two prints with one plate name in a row, such as a reprint | The job identifier or the start time tells them apart. A message from the first print cannot close the second |
| The owner starts a print on the printer's screen, with no plate name | No row is made, because no plate is known. The print is recorded at its end as today |
| The owner cancels at the printer's screen while spooled is down | Same as "finished while down", with the printer's cancel code deciding the result |
| The printer connection drops and returns | Nothing is closed because of the drop. Only a report from the printer closes a row |
| Two phones or an assistant ask for the same plate at the same time | There is one row, because the printer's job identifier is unique. The second request is shown the first |
| The first report after a restart shows a stale layer from the last print, such as layer 357 of 357 at 0 percent | The layer is ignored until the new print reports its own. Bambuddy found this case |
| The owner edits the queue or a spool choice during the print | The row keeps the snapshot taken at the start. The edit applies to later prints. [Editable print results](editable-print-results.md) covers fixing it afterward |
| The disk is full or the database is down at the start | The tracker keeps running in memory, as today, and tries to store the row at every report. The print is never delayed |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The row cannot be stored at the start | Nothing at first. After an hour a notice says the print is not saved yet | The memory tracker, as today |
| The end cannot be saved after the retries | A print flagged for review, with the reason | The end facts, tried again at the next start of the server |
| The grams cannot be read from the sliced file | The print is saved with the grams its plate had at the start, marked as an estimate. A plate that cannot be trusted charges nothing and the print is flagged for review. [Grams from the plate](../../data-model-phase-2.md#grams-from-the-plate) owns the rules | Everything else |
| Two rows claim one job | The older is closed as "end not seen" and flagged | Both rows, for the owner to inspect |

## Alternatives

- **Keep the memory tracker and rebuild it better.** Cheaper, but a print that ends during a deploy would still be lost.
- **Write a second history table and copy at the end.** Two places could disagree after a crash.
- **Save at every report.** Safe, but the printer reports several times a second. A minute of lost progress is acceptable.
- **Trust the printer's own history.** The X2D in LAN mode keeps none that spooled can read. Not checked.

## Consequences

- A deploy during a print no longer loses anything.
- The print list has a new state, "running", that every list and total must ignore.
- Review flags will appear after long outages. This is the honest answer instead of a made-up one.
- Other specs build on the stored row: [failure reasons](failure-reasons.md), [grams by layer](grams-by-layer.md), [spool per layer](spool-per-layer.md), [stored sliced file](stored-sliced-file.md).

## Not in this feature

- Reading the failure reason: [failure reasons](failure-reasons.md).
- The real filament of a stopped print: [grams by layer](grams-by-layer.md).
- Alerts while a print runs: [phone alerts](../eyes/phone-alerts.md).

## How we know it works

- Start a print, restart the server, and the print continues with the same start time.
- Stop the server, finish the print, start the server: one finished print with an unknown end and no minutes.
- Stop the server, start another plate on the printer, start the server: the old row is flagged, the new one is running.
- Send the end report twice: one print.
- On the real X2D: read what a Studio print reports for a start time and job identifier. Nobody has checked this.

## Open

- Does the X2D report a start time and a job identifier for a print sent from Studio? Not seen on our X2D.
- Does the progress include the start sequence of the printer? Not checked.
- Should a print that ended during an outage count minutes when the end time is unknown? The proposal says no. The owner decides.

## Sources

- Bambuddy: backend/app/main.py (the reconcile of stale active prints, the claim of a re-sent archive), CHANGELOG.md (the entries on stale prints and on a duration of 0 for an unknown end)
- spooled: apps/api/src/domain/services/print-tracker.ts, apps/api/src/application/use-case/follow-printer.ts, apps/api/src/application/use-case/settle-prints.ts, apps/api/src/application/use-case/report-of-print.ts, apps/api/src/application/use-case/record-print-job.ts, apps/api/src/domain/models/print-job.ts, apps/api/src/domain/services/judge-plate.ts, docs/data-model.md
