# Outside prints, phase B: the "To fill in" list, linking a print to a plate, and source links

Design spec (opus) for the implementer (sonnet). Branch `feat/outside-prints`, after phase A (`outside-prints-a-save-file.md`) is merged. Issue #201, parts 2 and 3. onesc approved on 2026-12-05 17:25.

## 1. Goal / intent

Phase A flags every job with no plate for review, and keeps the file of a run started outside spooled. The owner, Moss and Muse now need a place to finish these jobs. Examples: the 3 "ELEGOO Cardboard Spool Adapter" jobs of 2026-12-02 (`plate_id` null) and the jobs named "print.gcode".

Today `updatePrintJob` cannot change a job's plate. This phase adds four things:

- **Link to a plate:** `UpdatePrintJob` can set `plateId` on a job that has none. The job takes the plate's name, design and finished items through the correction path that already exists.
- **Make a plate from the saved file:** one call creates the plate, and the design when it is new, from the job's saved file, then links the job.
- **The "To fill in" list:** a list on the Prints page of the jobs with `needsReview`, with the actions for each job.
- **A source link on a design:** for example a MakerWorld page, so a reprint is easy. spooled never fetches it, because MakerWorld needs a login.

## 2. Acceptance criteria

1. WHEN `UpdatePrintJob` (HTTP PATCH or MCP) has `plateId`, and the job has no `plateId`, the system sets the job's `plateId`, its `plate` (the plate's name) and its `designId`. This happens in the same transaction as the rest of the correction. The history records `plate` and `design` changes.
2. WHEN a plate is linked to a successful job, the job's finished items and stock follow the plate's outputs, as `correctedItems` already does for a matched plate. The queue does not move. The grams do not change unless `filaments` is in the same call.
3. WHEN a plate is linked and the job has no `sliced_file_id`, the system links it to the plate's slice at `startedAt` (the `linkSlicedFile` rule). A job that already has a file keeps it.
4. WHEN `plateId` names a missing plate, the call fails with `PlateNotFound`. WHEN the job already has another `plateId`, the call fails with `PrintJobHasPlate`. When it is the same plate, nothing changes.
5. WHEN `MakePlateFromPrint` is called for a job with a saved file and no `plateId`, the system does all of this in one transaction:
   - It creates the design when `design.new` is given, with `sourceUrl` when one is given.
   - It creates the plate. `minutes` come from the file's prediction. Filaments and outputs are empty.
   - It stores the job's file for the plate as version 1, through the `storeSlicedFile` logic.
   - It links the job as in AC 1 and sets `needsReview` to false.

   It fails with `PrintJobHasNoFile` when the job has no file, and with `PrintJobHasPlate` when the job has a plate. A duplicate slug or plate name fails with the existing errors, and nothing is written.
6. The "To fill in" list on the Prints page shows every job with `needsReview`, newest first, with its count. Each row shows the name (plate, or "print.gcode"), the day, and the grams or "grams unknown". A job with no `plateId` has these actions:
   - **Link to a plate:** a plate picker sorted by `closestPlates`. It sends `{ plateId, needsReview: false }`.
   - **Make a plate from the file:** shown only when `slicedFileId` is set. A form asks for the design (an existing one, or a new name and slug with an optional source link) and the plate name.
   - **Keep as a one-off:** sends `{ needsReview: false }`.
   - **Not mine:** sends `{ needsReview: false, notes }`, where `NOT_MINE_NOTE` is added to the end of the notes.

   A job that has a plate shows only its review note and a link to the print.
7. `closestPlates(name, plates)` puts first the plates whose name or design name shares the most words with the job name. It ignores case, punctuation and `.gcode`/`.3mf`. Ties are sorted by the design's name. "ELEGOO Cardboard Spool Adapter" puts a plate of a design with that name first.
8. A design has `sourceUrl`: an `http`/`https` URL of at most 2000 characters, or null. `CreateDesign` and `UpdateDesign` accept it (null clears it). The design page shows it as a "Source" link and can edit it. The MCP descriptions say that spooled never downloads from it.
9. `PrintJob` gains `slicedFileId`, on HTTP and MCP.

## 3. Files likely to change

API (`apps/api/src`):

- `application/use-case/update-print-job.ts`: `plateId` in `UpdatePrintJobChanges`, and the plate patch.
- `domain/services/print-correction.ts` and `domain/models/print-job-edit.ts`: the `plate` and `design` field changes.
- `domain/models/print-job-has-plate.ts` (new) and `print-job-has-no-file.ts` (new), with their HTTP and MCP failure mapping.
- `application/use-case/make-plate-from-print.ts` (new). It reuses the inner effects of `create-design`, `create-plate` and `store-sliced-file`. Export them if needed, and do not copy them.
- `presentation/http/api.ts` and its handlers: `POST /print-jobs/:id/plate`. `presentation/mcp/print-job-tools.ts`: the `MakePlateFromPrint` tool, and `UpdatePrintJob` description text for `plateId`.
- `domain/models/print-job.ts` and `infrastructure/db/print-job-repository.ts`: `slicedFileId` on reads, and a `setPlate` patch.
- `domain/models/design.ts`, `create-design.ts`, `update-design.ts`, `infrastructure/db/design-repository.ts`, `schema.ts` and a migration: `design.source_url`.

Web (`apps/web/src`):

- `features/prints/fill-in.ts` (new): `closestPlates` and the row text.
- `features/prints/components/fill-in-list.tsx` (new), placed in `print-board.tsx`.
- `features/designs/components/design-detail.tsx`: the source link.
- The regenerated client.

Do not touch anything outside these files without flagging it.

## 4. Non-goals / constraints

- No unlinking and no relinking to another plate. That stays a manual fix.
- Linking does not charge grams and does not advance or create a queue entry.
- No fetching from `sourceUrl`.
- No change to which jobs are flagged for review. Phase A owns that.
- "Not mine" only clears the flag and adds the note. The job still counts in costs and statistics. Open question for onesc: should "not mine" also leave the job out of the totals?
- Every write goes through a use case. The web composes nothing: one action is one API call.
- Follow the existing Effect 4 patterns, tagged errors and `seenUpdatedAt` checks.

## 5. Test plan

Write the failing tests first.

- `update-print-job.test.ts`, with db tests next to `print-correction.db.test.ts`:
  - Link a plate to a successful stock job with no plate, and expect plate, design, items, stock and history to be set (AC 1, 2).
  - The file rule (AC 3).
  - Missing plate, another plate and the same plate (AC 4).
- `make-plate-from-print.db.test.ts`, using the phase A fixture:
  - A new design with `sourceUrl`, and an existing design. Expect the plate's minutes to be 19, version 1 to hold the job's file, and the job to be linked with `needsReview` false (AC 5).
  - Failures roll back: a duplicate slug, no file, and a job that already has a plate.
- `presentation/mcp/failures.db.test.ts`: `PrintJobHasPlate` and `PrintJobHasNoFile` reach the tool text.
- `design` db test: `sourceUrl` round-trips and null clears it. A bad URL fails the decode (AC 8).
- Web `fill-in.test.ts`: `closestPlates` with the ELEGOO case and the `.gcode` case, and the row texts (AC 6, 7).
- Web component test, if the Prints page has them: the actions show by job state (AC 6).

Run `mise run check` and `pnpm --filter web api:generate`.

## 6. Interfaces / contracts

```ts
// update-print-job.ts
plateId: Schema.optionalKey(PlateId.annotate({ description:
  "Links a print that has no plate to this plate, from ListPlates. The print takes the plate's name, design and finished items. Refused when the print already has a plate." }))

// print-job-edit.ts: added changes
changed("plate", Schema.OptionFromNullOr(Name)), changed("design", Schema.OptionFromNullOr(Slug))

// make-plate-from-print.ts
export const MakePlateFromPrintInput = Schema.Struct({
  id: PrintJobId, seenUpdatedAt: Moment, plateName: PlateNameInput,
  design: Schema.Union([
    Schema.Struct({ slug: Slug }),
    Schema.Struct({ new: Schema.Struct({ slug: Slug, name: Name, sourceUrl: Schema.optionalKey(SourceUrl) }) }),
  ]),
})
// success: CorrectedPrintJob, the same shape that UpdatePrintJob returns

// design.ts
export const SourceUrl = Schema.String.check(/* URL parses, protocol http: or https:, length <= 2000 */)
sourceUrl: Schema.OptionFromNullOr(SourceUrl)

// errors
class PrintJobHasPlate extends Schema.TaggedError<PrintJobHasPlate>()("PrintJobHasPlate", { id: PrintJobId, plateId: PlateId }) // like PrintJobNotFound, category "conflict"
class PrintJobHasNoFile extends Schema.TaggedError<PrintJobHasNoFile>()("PrintJobHasNoFile", { id: PrintJobId }) // category "conflict"

// web fill-in.ts
export const closestPlates: (jobName: string, plates: ReadonlyArray<PlateChoice>) => ReadonlyArray<PlateChoice>
export const NOT_MINE_NOTE = "Not mine: dismissed from To fill in."
```

## 7. Stop condition

If the spec is wrong or ambiguous, stop and report; do not guess. Examples:

- `correctedItems` cannot take a new plate without a change to `setMoves`.
- `storeSlicedFile` cannot run inside an outer transaction.
- Phase A's `OUTSIDE_NOTE` flag is missing.
