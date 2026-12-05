# Link a print spooled started to its plate, queue entry and grams

Design spec (opus) for the implementer (sonnet). Branch `fix/print-job-link`.

## 1. Goal / intent

Every print spooled starts through Studio on ceres comes back from the X2D as `print.gcode`, so spooled cannot find its plate, its queue entry or its grams.

**Cause, with evidence:**

- `FileLinks.sign` (`apps/api/src/infrastructure/files/signed-file-links.ts`) gives the driver `/api/print-files/<uuid>?expires=…&signature=…`. The path has no `.3mf` name. The API log shows the driver fetching `GET /api/print-files/01a2402f-…` at 03:37:50Z, for start `01a24447-…`.
- `fileName` in the driver (`apps/studio-driver/src/infrastructure/print-download.ts`) falls back to `print.gcode.3mf` when the last path segment does not end in `.3mf`. Studio names the project after the file without `.3mf`, so the project is `print.gcode`. The evidence trees `…/evidence/2026-12-05T03-{30,42}-*-print-prepare/main.tree.md` show `AXWindow "print.gcode"`.
- Studio sends the project name as the printer's `subtask_name`. The X2D reports `print.gcode`. The `fileUrl` is a Bambu cloud HTTPS URL, which `printFilePaths` cannot read over FTP. That causes "the printer did not name a file that can be read over FTP".
- Every link after Send keys on that reported name:
  - `confirmPrintStart` needs `reading.plate == start.plateName`.
  - `readPlateAtStart` → `judgePlate` gives "no plate is recorded under the name print.gcode".
  - The `move_queue_entry` action (subject = plate name), `matchRunEntry` in `record-print-job` and `entryOnPrinter` all match by plate name.
- So the start fails ("The printer did not start", start `01a24496-…` at 05:05:49Z, while the run was first seen at 05:04:41Z). The job gets no `plate_id`, and the queue entry stays `queued` with no `print_job_id`. A manual Studio print of a file downloaded the same way (`01a242c9-…`) has the same name.
- On the 03:52 run, Send timed out on the driver ("Studio didn't get the command through", 03:53:37Z), but the printer had already started at 03:53:29Z. The link must also hold for a start that failed after Send.

**Fix:** link by the start spooled itself made. A run the printer first reports soon after spooled pressed Send is that start's run. The run carries the start's queue entry, plate id and plate name, whatever the printer calls the file. Bonus: the signed link ends in `<plate>.3mf`, so Studio and the printer also show the plate's name. A print started by hand in Studio still matches by name only, as today.

## 2. Acceptance criteria

1. WHEN start-print presses Send, the system records `sentAt` on the PrintStart before it runs the `print-send` command.
2. WHEN the printer first reports a new run, and the latest PrintStart has `sentAt` and no linked run, and the run's `firstSeenAt` is between `sentAt − 15 s` and `sentAt + 5 min`, the system links the run to that start. The start becomes `started` with no error and with `runFirstSeenAt` set. This holds even when the start had already failed after Send (timeout, restart, "did not start").
3. WHEN a run is linked, its plate name everywhere is the start's plate name: the reading's `plate`, the `Started` change, the stored RunRecord, the event `plateName` and the recorded job's `plate`. It is never the reported `print.gcode`.
4. WHEN a run is linked, the plate is read by the plate id from the start's queue entry, not by name. Grams are `Trusted` when the plate is current, and the job gets `plate_id`. A duplicate plate name on another design does not make it Ambiguous.
5. WHEN a linked run's start is saved (`saveStart`), the system marks that exact queue entry `printing`, in the same transaction, when its status is `queued`. WHEN the linked run is recorded, the system uses that entry for purpose and `advanceQueue` (`done` + `printJobId` on success), when the entry is still queued or printing.
6. WHEN no start qualifies (a manual print, no `sentAt`, outside the window, or the start is already linked), behaviour is unchanged. Plate and queue entry match by the reported name.
7. A second run first seen after a start is linked is not linked to it.
8. (Bonus) WHEN the system signs a print-file link for a start, the path is `/api/print-files/<id>/<safe>.3mf`. `safe` is the plate name with `[^\w.-]` replaced by `_` and cut to 100 characters. When nothing is left, `safe` is `print`. The old path `/api/print-files/<id>` still serves.
9. PrintStart records already stored without the new fields still decode.

## 3. Files likely to change

- `apps/api/src/domain/models/print-start.ts`: add `sentAt` and `runFirstSeenAt`.
- `apps/api/src/domain/services/print-starts.ts`: add `linkRun`, and support it in `PrintStartsInMemory`.
- `apps/api/src/infrastructure/db/command-store.ts`: a change-latest-by-id that ignores `open`, for `linkRun`.
- `apps/api/src/domain/services/run-link.ts` (new): `RunLink` schema and `startOfRun`.
- `apps/api/src/domain/models/running-print.ts`: add `startLink` to `RunRecord`.
- `apps/api/src/domain/services/print-tracker.ts`: `linkRun(tracker, link)`. Every place that derives `plateName` from `subtaskName` prefers the link's name.
- `apps/api/src/domain/services/printer-reading.ts`: `plate` prefers the run's link name.
- `apps/api/src/application/use-case/start-print.ts`: set `sentAt` before Send.
- `apps/api/src/application/use-case/follow-printer.ts`: link at `startsRun`. `readPlate` and `confirmPrintStart` use the link.
- `apps/api/src/application/use-case/confirm-print-start.ts`: confirm by link.
- `apps/api/src/application/use-case/read-plate-at-start.ts` and `match-printed-plate.ts`: take an optional `PlateId`.
- `apps/api/src/application/use-case/settle-prints.ts` (saveStart), `start-queued-plate.ts` (or a new `start-linked-entry.ts`), `report-of-print.ts` and `record-print-job.ts`: carry `queueEntryId` and `plateId` from the link.
- Bonus: `domain/services/file-links.ts`, `infrastructure/files/signed-file-links.ts`, `presentation/http/api.ts` and `presentation/http/sliced-file-handlers.ts`.
- Tests next to each file.

Do not touch anything outside these files without flagging it. Do not change `apps/studio-driver`: it already keeps a `.3mf` name from the link.

## 4. Non-goals / constraints

- No reading of grams from the cloud `fileUrl`. FTP reading stays as it is. Grams come from the linked plate.
- No change to manual-print matching or to `judgePlate` rules beyond matching by id.
- No migration: the new fields live in jsonb (`command.record`, `running_print.run`). Use `Schema.OptionFromOptionalKey` (or `OptionFromOptionalNullOr`) so old rows decode.
- Every write still goes through use cases. Follow the existing Effect patterns: `noteUnlessInterrupted` for listener-side failures (a failed link is logged, and the run falls back to name matching), and `transactor.run` for paired writes.
- Do not widen `startWindow` (60 s). The link replaces the name check, and a linked start confirms on the run's first report, not on `printing`.
- Do not touch display :77, the live driver, `~/src/spooled-studio-driver-linux-gaps` or Dokploy.

## 5. Test plan

Write the failing tests first.

- `domain/services/run-link.test.ts` covers AC 2, 6 and 7. Window edges at −15 s and +5 min, no `sentAt`, already linked, and a failed start with `sentAt`.
- `application/use-case/start-print.test.ts` covers AC 1: `sentAt` is set before `print-send` runs and is absent when prepare fails.
- `infrastructure/printer/printer-listener.test.ts` covers AC 2–5 and 7. Begin a start with `sentAt`, then feed reports with `subtask_name: "print.gcode"` and a cloud URL. Expect:
  - the reading plate is `hangers`
  - the start is `started`
  - the running print `startLink` is set
  - after settle, the job has `plate = hangers`, `plate_id` set and plate grams, and the queue entry is `done` with `printJobId`

  Repeat with the start already `failed` after Send. A manual run with no start keeps `print.gcode` and `Unmatched` (AC 6).
- `infrastructure/db/command-store.db.test.ts` covers AC 2 and 9: `linkRun` on a failed start, and an old record without the new keys decodes.
- `infrastructure/db/running-print.db.test.ts` covers AC 9: an old `run` JSON without `startLink` decodes.
- `application/use-case/record-print-job.test.ts` covers AC 4 and 5: a given `plateId` and `queueEntryId` win over the name, including a duplicate name on two designs.
- `infrastructure/files/signed-file-links.test.ts` and the HTTP handler test cover AC 8.

Command: `mise run check`. It needs Postgres, so run `mise run db:up` first if it says so.

## 6. Interfaces / contracts

```ts
// print-start.ts: added fields
sentAt: Schema.OptionFromOptionalKey(Schema.Date)          // set just before print-send
runFirstSeenAt: Schema.OptionFromOptionalKey(Schema.Date)  // the linked run

// run-link.ts
export const RunLink = Schema.Struct({
  startId: Schema.String, queueEntryId: QueueEntryId,
  plateId: Schema.OptionFromNullOr(PlateId), plateName: Name,
})
export const linkWindow = { before: Duration.seconds(15), after: Duration.minutes(5) }
// Pure. Some only when start.sentAt is Some, runFirstSeenAt is None and firstSeenAt is in the window.
export const startOfRun: (start: Option<PrintStart>, firstSeenAt: Date) => Option<PrintStart>

// print-starts.ts
readonly linkRun: (id: string, firstSeenAt: Date, at: Date) => Effect<Option<PrintStart>, DbError>
// Latest start only, any state, refused when runFirstSeenAt is already Some.
// Sets runFirstSeenAt, state "started", error None, settledAt = at.

// running-print.ts RunRecord
startLink: Schema.OptionFromOptionalKey(RunLink)

// print-tracker.ts
export const linkRun: (tracker: PrintTracker, link: RunLink) => PrintTracker // sets run.startLink and run.plateName
export const runPlateName: (run) => Option<string> // startLink.plateName, else the reported name

// match-printed-plate.ts / read-plate-at-start.ts
matchPrintedPlate(plateName, designId, plateId?: Option<PlateId>) // plateId Some → findById → Matched, or Unmatched if gone
readPlateAtStart(plateName, start, plateId?: Option<PlateId>)

// record-print-job ReportedPrint / PrintJobToStore: added, internal only, not on the MCP or HTTP schema
queueEntryId: Option<QueueEntryId>; plateId: Option<PlateId>

// file-links.ts (bonus)
readonly sign: (slicedFileId: string, plateName?: string) => Effect<string>
// GET /api/print-files/:id/:name, the same handler and verification as /print-files/:id. name is ignored on the server.
```

At link time in `follow-printer.track`, when `startsRun(before, after)` is true:

1. Read `PrintStarts.latest` and apply `startOfRun`.
2. Look up the queue entry by `start.queueEntryId` to get `plateId`.
3. Call `linkRun` on the tracker, then `starts.linkRun`.
4. If any step fails, note the failure and do not link.

`confirmPrintStart` then has nothing left to confirm for a linked start. Keep its name rule only for an unlinked start.

## 7. Stop condition

If the spec is wrong or ambiguous, stop and report; do not guess. Examples: `startsRun` does not fire on the first report of a run, a schema option does not exist in this Effect version, or the queue entry has no plate id.
