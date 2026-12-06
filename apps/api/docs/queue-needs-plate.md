# A queue entry must have a plate

Design spec (opus) for the implementer (sonnet). Branch `fix/queue-needs-plate`. Issue #200. onesc agreed on 2026-12-05.

## 1. Goal / intent

On 2026-12-05 an agent queued "Size test in black ELEGOO PETG…" through MCP `AddQueueEntry` with only a `label`. The entry had no plate, design or minutes, so nobody could print it. It also showed as "outside fab", "17:44 – 17:44" and "time unknown", and it moved the estimate of every later run.

**Fix:** a new queue entry always has a plate.

- `AddQueueEntryInput.plateId` becomes required and `label` leaves the input. When `plateId` is missing, HTTP and MCP both refuse the call with one clear message: add the design and its plate first, then queue the plate.
- The domain type for a new entry (`NewQueueEntry`) takes a `PlateId`, not an `Option`. A future caller then cannot insert a plate-less entry.
- The JSON Schema for HTTP and MCP marks `plateId` as required, and the tool description gives the rule. An agent learns the rule before it calls.
- Old label-only rows stay as they are. They still read, list and plan as they do today. A one-off read-only query lists them for the owner.

## 2. Acceptance criteria

1. WHEN `AddQueueEntry` (MCP) or `POST /api/queue` (HTTP) has no `plateId`, the system refuses the call and adds no row. The issue text is exactly `MESSAGE` (see section 6).
2. WHEN HTTP refuses such a body, the response is 400 with `kind: "BadRequest"`, and `detail.issue` contains `MESSAGE`. This is the `badRequest` path in `http-failure.ts`, which does not change.
3. WHEN MCP refuses such a call, the text of the tool's error result contains `MESSAGE`.
4. WHEN the call has a valid `plateId`, behaviour is unchanged: plate lookup, readiness, `printAnyway`, `orderId`/`dueOn` rules and default `minutes`. A stored entry gets `label = null`.
5. The OpenAPI document and the MCP tool's input JSON Schema list `plateId` as required and have no `label` property.
6. The `AddQueueEntry` tool description gives the rule (section 6) and no longer mentions a label or "something that is no recorded plate".
7. WHEN the database holds an old entry with `plate_id IS NULL` and a `label`, `ListQueue`, `GET /api/queue`, `UpdateQueueEntry` and the planner work as before. The read model and the table do not change.
8. Entries for an order (`orderId`) follow the same rule and nothing else changes for them. `PlanQueue` already gives every entry a plate, and it only changes to match the new `NewQueueEntry` type.

## 3. Files likely to change

- `apps/api/src/application/use-case/add-queue-entry.ts`:
  - `plateId` becomes required with the key annotation, and `label` is removed.
  - Remove the struct-level `.check` ("a plateId or a label").
  - `storeEntry` always calls `findPlate`. `plate` and `readiness` stop being `Option`s inside it, and `checkEntry` still gets `Option.some(readiness)`.
- `apps/api/src/domain/repositories/queue-repository.ts`: in `NewQueueEntry`, `plateId: PlateId` replaces `Option<PlateId>`, and `label` is removed.
- `apps/api/src/infrastructure/db/queue-repository.ts`: `insert` writes `plateId` as is and `label: null`.
- `apps/api/src/application/use-case/plan-queue.ts`: `plateId: plate.id`, and remove `label: Option.none()`.
- `apps/api/src/presentation/mcp/queue-tools.ts`: the `AddQueueEntryTool` description.
- `apps/api/src/infrastructure/db/ready-to-print.db.test.ts` and `print-report.db.test.ts`: change the label-only fixtures (section 5).
- `apps/web/openapi.json` and `apps/web/src/services/api/_generated/spooled.ts`: regenerate them with `pnpm --filter web api:generate`. Do not edit them by hand.
- Fakes that implement `insert` (`update-print-job.test.ts`, `record-print-job.test.ts` and others): change them only when they stop compiling.

Do not touch anything outside these files without flagging it.

## 4. Non-goals / constraints

- **No migration.** Keep `queue_entry.label`, the nullable `plate_id` and `queue_entry_subject_check`. Old rows must still load.
- Do not change `QueueEntry`, `QueueEntryRecord`, `CheckedQueueEntry`, `QueuedEntry`, `checkEntry` or the planner. Do not change the descriptions that explain a run without a plate ("Null for an entry without a plate" and similar). Those rows still exist.
- **Do not delete or change old label-only rows,** in code or by hand. Do not run anything against the live database. The owner or moss runs the one-off query below.
- Keep the plain `badRequest` path. Do not add a new tagged error class, because the schema refuses the call before the use case runs. (`PlateId` refuses an explicit `"plateId": null` with the standard type message. That is acceptable.)
- Follow the existing Effect 4 patterns. Use `Schema.annotateKey` (or `.annotateKey`) with `messageMissingKey` and `description`. Keep the field's value annotations through `.annotate`.
- The web app has no "add to queue" form today. Only the generated client changes there.

One-off check for the owner. It is read-only, and it goes in the PR description only:

```sql
select id, label, status, minutes, created_at
from queue_entry
where plate_id is null
order by created_at;
```

## 5. Test plan

Write the failing tests first.

- **AC 1 and 2:** in `ready-to-print.db.test.ts`, replace "adds a run without a plate, which only its ticks keep from starting" with "refuses a run without a plate":
  - `Effect.flip(addRun({ label: "Calibration cube", purpose: "personal" }))`. `addRun` is `decoded(...)`, so the decode fails, and the issue message contains `MESSAGE`.
  - `listQueue()` stays empty.
- **AC 2, HTTP:** add a case next to the existing BadRequest tests in `apps/api/src/presentation/http/http-failure.test.ts`, or in the HTTP db test that posts to `/api/queue`:
  - Post `{ purpose: "personal", label: "x" }`.
  - Expect 400, `kind: "BadRequest"` and `detail.issue` containing `MESSAGE`.
- **AC 3, MCP:** in `presentation/mcp/failures.db.test.ts`, use the existing `connect`/`call` helpers.
  - Call `AddQueueEntry` with `{ purpose: "personal", label: "x" }`.
  - Expect `isError: true` and text containing `MESSAGE`.
  - The text may not be a `Failure` JSON, so assert with `toContain`.
- **AC 4:** the tests that already queue by `plateId` stay green. These are `ready-to-print`, `plate-version`, `print-start`, `running-print` and `print-correction`. Also add one assertion that an added entry has `label` equal to `Option.none()`.
- **AC 4 fixture:** `print-report.db.test.ts` currently calls `addRun({ label: "bell-lever", minutes: 60, … })`. Create a plate the way the neighbouring db tests do, then call `addRun({ plateId, minutes: 60, purpose: "personal", printAnyway: true })`. The timing assertions stay the same.
- **AC 5:** in `presentation/mcp/toolkits.test.ts`, or a new small test, assert two things about the `AddQueueEntry` input JSON Schema: `required` includes `"plateId"`, and `properties` has no `label`. After `api:generate`, `QueueAddQueueEntryBody` must have `plateId: string` (required) and no `label`.
- **AC 7:** `queue-order.test.ts` builds label-only `QueueEntryRecord`s in memory. It must stay untouched and green. Add one db test in `ready-to-print.db.test.ts` that inserts a label-only row straight into `queueEntryTable`, then checks that `listQueue()` returns it with `readiness` equal to `Option.none()`.
- **AC 8:** the existing `plan-queue` tests stay green.

Run `mise run check`. It needs Postgres, so run `mise run db:up` first. Regenerate the web client with `pnpm --filter web api:generate`.

## 6. Interfaces / contracts

```ts
// add-queue-entry.ts
export const PLATE_REQUIRED_MESSAGE =
	"A queue entry needs a plate. Add the design and its plate first with CreateDesign and CreatePlate, then queue the plate by its plateId from ListPlates."

export const AddQueueEntryInput = Schema.Struct({
	plateId: PlateId.annotate({
		description:
			"The id of the plate to print, from ListPlates. Required: every run prints a recorded plate.",
	}).pipe(Schema.annotateKey({ messageMissingKey: PLATE_REQUIRED_MESSAGE })),
	minutes,
	purpose,
	orderId,
	dueOn,
	priority,
	printAnyway,
	notes, // unchanged
})

// queue-repository.ts (domain)
export type NewQueueEntry = Pick<
	QueueEntry,
	| "id"
	| "minutes"
	| "purpose"
	| "orderId"
	| "dueOn"
	| "priority"
	| "status"
	| "printAnyway"
	| "notes"
> & { readonly plateId: PlateId }
```

`MESSAGE` in section 2 means `PLATE_REQUIRED_MESSAGE`. Tests import the constant. They do not copy the string.

New `AddQueueEntry` tool description. The rest of the current text stays as it is:

> Add one print run to the queue by hand, such as a personal print or a test coupon. Every run needs a plate: give its id from ListPlates. A call without a plateId is refused. If the thing to print has no design or plate yet, add them first with CreateDesign and CreatePlate, then queue the plate. Use PlanQueue for runs that cover orders and stock targets. Each call adds one run … _(the rest is unchanged, from "A plate that is not ready…" on)_

## 7. Stop condition

If the spec is wrong or ambiguous, stop and report. Do not guess. Examples:

- `messageMissingKey` does not reach the HTTP `detail.issue` or the MCP error text.
- Removing `label` breaks a caller that is not listed here.
