# Outside prints, phase A: save the file at the start, and say so

Design spec (opus) for the implementer (sonnet). Branch `feat/outside-prints`. Issue #201, parts 1 and 4. onesc approved on 2026-12-05 17:25. **Phase A ships first.** Phase B (`outside-prints-b-fill-in.md`) needs the saved file and the review flag from this phase.

## 1. Goal / intent

A print started outside spooled (Bambu Handy, or Studio by hand) has no plate in spooled. The job gets no grams, and the Printer card says "Filament may run out / no plate is recorded under the name …". The printer reports the run's file as a Bambu cloud HTTPS link (`running_print.run.fileUrl`). The link is signed, valid for about 1 hour, and needs no login. On 2026-12-05 moss fetched one with plain curl: HTTP 200, an 836 KB `.gcode.3mf` with `used_g="4.63"`, `type="PETG"` and `prediction="1163"`.

**Fix:** while the run is on the printer, spooled downloads that file once and keeps it as a `sliced_file`, the same way sliced files are stored now. At the end, the file gives the job its grams, and the job links to it. While the run prints, the Printer card says "Printed outside spooled" with the file's grams, or "grams unknown", in place of the filament warning. A job with no plate is always flagged for review, so phase B can list it.

**The signed URL is a secret.** It must never be in a log, a failure note, an error message, a test name or test output. It stays only where it is today, in `running_print.run`.

## 2. Acceptance criteria

1. WHEN a stored running print (`ended` set or not) has `fileUrl` with protocol `https:`, has no `startLink`, was first seen less than 1 hour ago, and its `run_file` row has no file and fewer than 3 attempts, the system downloads the URL on its next 15-second tick.
2. WHEN the download is a sliced 3MF (`slicedFileFingerprint` is Some), the system stores it with `SlicedFileRepository.storeLoose`, which reuses a copy with the same fingerprint. The `run_file` row then gets the file id, the filaments and the seconds of the printed plate, in one transaction. The filename is `<subtask name>.gcode.3mf`, or `print.gcode.3mf` when there is no name.
3. WHEN the download fails, the row gets `attempts + 1` and a fixed `failure` phrase (section 6). The phrase, the log line and the noted failure never contain the URL or any query string.
4. The download refuses a body over `maxSlicedFileBytes` and stops after 60 s.
5. WHEN a finished print's `PrintFile` names a run that has a saved file, and the printer's copy cannot be read, the system reads the grams from the saved file before it tries the plate's kept copy. `keptFile` is None, because this is the file that printed.
6. WHEN the job of such a run is stored, its `sliced_file_id` is the saved file, not the plate's latest slice.
7. WHEN the system records a printer job that has no `startLink`, and its plate name matches no plate (`Unmatched`), the job has `needsReview = true` and its review note ends with `OUTSIDE_NOTE`. This holds when the grams came from the saved file too.
8. WHEN a run has no `startLink` and its plate is `Distrusted` with `unknownPlate: true`, its slot lines are exactly one `Outside` line: the saved file's filaments and minutes, or empty filaments and no minutes when no file is saved yet.
9. The web shows an `Outside` line as a note, not under "Filament may run out". The text is "Printed outside spooled, grams unknown" with no filaments, and "Printed outside spooled. The file uses 4.63 g PETG (about 19 min)." with them.
10. An `Outside` line raises no filament-short alert, and `isWarning` is false for it.
11. Runs that spooled started (`startLink` Some), runs with an `http:` link, and runs with a plate behave as before.
12. Old `running_print.run`, `ended` and `PlateAtStart` JSON without the new keys still decode.

## 3. Files likely to change

- `infrastructure/db/schema.ts` and a new migration (`pnpm --filter api db:generate`): add the `run_file` table.
- `domain/models/run-file.ts` (new) and `domain/repositories/run-file-repository.ts` (new), with `infrastructure/db/run-file-repository.ts` and `repositories-live.ts`.
- `domain/repositories/sliced-file-repository.ts` and `infrastructure/db/sliced-file-repository.ts`: add `storeLoose`.
- `domain/services/cloud-files.ts` (new port) and `infrastructure/files/cloud-files.ts` (new): fetch with a size cap and a timeout.
- `application/use-case/save-run-files.ts` (new) and `presentation/printer/server.ts`: a 15-second loop, like `countingDown`, wrapped in `keepFailures("printer-listener", "save the file of a print")`.
- `infrastructure/printer/slice-info.ts`: read the `prediction` metadata into `SlicedPlate.seconds`.
- `domain/models/finished-print.ts`, `domain/services/print-tracker.ts` (`finish`): `PrintFile.runFirstSeenAt`.
- `infrastructure/printer/kept-files.ts`: the saved file comes before the plate's kept copy.
- `application/use-case/report-of-print.ts`, `settle-prints.ts`, `record-print-job.ts` (`reviewOf`, `PrintJobToStore.slicedFileId`) and `infrastructure/db/print-job-repository.ts` (`linkSlicedFile` prefers the given id).
- `domain/models/plate-at-start.ts` and `domain/services/judge-plate.ts`: `Distrusted.unknownPlate`.
- `domain/models/slot-line.ts`, `domain/services/slot-lines.ts`, `application/use-case/read-run-slot-lines.ts` and `alert-filament-short.ts`: the `Outside` line.
- Web: `features/shared/slot-lines.ts`, `features/shared/components/slot-warning.tsx` and the regenerated client (`pnpm --filter web api:generate`).
- Fixture: `infrastructure/printer/fixtures/outside-print.gcode.3mf` with a README entry (section 5).

Do not touch anything outside these files without flagging it.

## 4. Non-goals / constraints

- No reading from MakerWorld. It needs a login. No host allowlist either: the rule is `https:` and no `startLink`.
- Do not change the job's `minutes`. They stay the printer's start and end. The file's seconds are for the card and for phase B.
- Do not try to match the file's filaments to spools while the run prints. The end of the print charges spools from the file, as it does from the printer's copy.
- Do not log the raw `fetch` error or its `cause`, because Node puts the URL in some of them. Map every failure to a phrase in section 6. Annotate logs with `firstSeenAt` only.
- Old rows are not back-filled. The 2026-12-02 jobs are phase B's work.
- Do not touch the live database, the printer, Dokploy or the studio driver.

## 5. Test plan

Write the failing tests first. **Fixture:** the repo is public, and the full file holds a MakerWorld designer's model under the Standard Digital File License, with their user ids. Do not commit it. Build a cut-down zip from `~/src/spooled-files/elegoo-cardboard-spool-adapter-petg.gcode.3mf` with only `Metadata/slice_info.config` and `Metadata/plate_1.json` copied as they are, plus a 3-line fake `Metadata/plate_1.gcode`. Say so in the fixtures README.

- `infrastructure/printer/slice-info.test.ts`: the fixture reads as 1 plate, PETG `#000000FF` 4.63 g, 1163 s (AC 2).
- `application/use-case/save-run-files.test.ts`, with a fake `CloudFiles` and in-memory repositories (AC 1–4, 11): it saves once and is not fetched again; `startLink`, `http:`, an age over 1 h and 3 attempts are skipped; each failure kind stores its phrase. One assertion: no stored or logged text contains the URL. Use a URL with a marker such as `?signature=SECRET`.
- `infrastructure/files/cloud-files.test.ts`, against a local `node:http` server: 200, 403 → `login`, a body over the cap → `too-large`, and a timeout.
- `infrastructure/db/run-file.db.test.ts`: `storeLoose` reuses a fingerprint, and saveFetched and saveFailure round-trip (AC 2, 3).
- `infrastructure/printer/kept-files.test.ts`: a run file comes before the plate copy, with `keptFile` None (AC 5).
- `infrastructure/db/print-report.db.test.ts` or `running-print.db.test.ts`: an outside run with a saved file settles to a job with 4.63 g charged, the saved `sliced_file_id`, `needsReview` true and `OUTSIDE_NOTE` (AC 6, 7). Old JSON decodes (AC 12).
- `domain/services/slot-lines.test.ts` and `alert-filament-short` (AC 8, 10). Web: `slot-lines.test.ts` gives both texts (AC 9).

Run `mise run check`. Run `mise run db:up` first if it asks.

## 6. Interfaces / contracts

```ts
// schema.ts
run_file: first_seen_at timestamptz PK (same value as running_print.first_seen_at, no FK),
  sliced_file_id uuid null → sliced_file, filaments jsonb not null default '[]',
  seconds integer null, attempts integer not null default 0, failure text null, timestamps

// run-file.ts
export const RunFileFilament = Schema.Struct({ type: Schema.String, colour: Schema.String, grams: Grams })
export const RunFile = Schema.Struct({ firstSeenAt: Schema.Date, slicedFileId: Schema.OptionFromNullOr(SlicedFileId),
  filaments: Schema.Array(RunFileFilament), seconds: Schema.OptionFromNullOr(Schema.Int),
  attempts: Schema.Int, failure: Schema.OptionFromNullOr(CloudFileFailure) })
export const CloudFileFailure = Schema.Literals(["login", "gone", "http", "timeout", "too-large", "network", "not-sliced"])

// cloud-files.ts (port)
export class CloudFileFailed extends Data.TaggedError("CloudFileFailed")<{ readonly kind: CloudFileFailure }> {}
readonly fetch: (url: Redacted.Redacted<string>) => Effect<Uint8Array, CloudFileFailed>
// 401, 403 → login; 404, 410 → gone; other non-2xx → http

// run-file-repository.ts
find: (firstSeenAt: Date) => Effect<Option<RunFile>, DbError>
saveFetched: (firstSeenAt: Date, file: { slicedFileId; filaments; seconds }, at: Date) => Effect<void, DbError>
saveFailure: (firstSeenAt: Date, kind: CloudFileFailure, at: Date) => Effect<void, DbError> // upsert, attempts + 1

// sliced-file-repository.ts
storeLoose: (file: NewSlicedFile, at: Date) => Effect<SlicedFileInfo, DbError> // no plate_sliced_file row

// finished-print.ts PrintFile
runFirstSeenAt: Schema.OptionFromOptionalKey(Schema.Date)
// plate-at-start.ts Distrusted
unknownPlate: Schema.optionalKey(Schema.Literal(true)) // judgePlate sets it on Unmatched only
// slot-line.ts
Outside: { filaments: Schema.Array(RunFileFilament), minutes: Schema.OptionFromNullOr(Schema.Int) }
// record-print-job.ts
export const OUTSIDE_NOTE = "Printed outside spooled: link it to a plate, or keep it as a one-off."
```

Wrap the URL in `Redacted` the moment it leaves `run.fileUrl`, and unwrap it only inside the fetch. Minutes are `Math.round(seconds / 60)`. A file with more than one plate gives empty filaments and no seconds, because the run gives no plate number until it ends.

## 7. Stop condition

If the spec is wrong or ambiguous, stop and report; do not guess. Examples: `fileUrl` is not yet in `running_print` when a run starts, `slicedFileFingerprint` refuses the cloud file, or an `Unmatched` job is already marked for review by another path.
