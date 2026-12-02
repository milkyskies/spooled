import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option } from "effect"
import { retryAction, skipAction } from "../../application/use-case/change-action"
import { listActions } from "../../application/use-case/list-actions"
import { runDueActions } from "../../application/use-case/run-due-actions"
import { savePrintEvent } from "../../application/use-case/save-print-event"
import { PrinterJobId } from "../../domain/models/print-job"
import { ActionRepository } from "../../domain/repositories/action-repository"
import { emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const started = (key: string, plateName: Option.Option<string> = Option.some("body")) =>
	savePrintEvent({
		kind: "print_started",
		key,
		printerJobId: Option.some(PrinterJobId.make(key)),
		printJobId: Option.none(),
		plateName,
		occurredAt: new Date("2026-12-01T10:00:00Z"),
	})

const only = Effect.gen(function* () {
	const [action, ...rest] = yield* listActions({})

	expect(rest).toEqual([])

	if (action === undefined) return yield* Effect.die("no action was saved")

	return action
})

describe.skipIf(Option.isNone(testDatabaseUrl))("events and actions, against Postgres", () => {
	layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
		it.effect("saves a fact once, and the work it leads to once", () =>
			Effect.gen(function* () {
				yield* emptyDatabase

				expect(yield* started("print_started:one")).toBe(true)
				expect(yield* started("print_started:one")).toBe(false)

				expect(yield* listActions({})).toHaveLength(1)
			}),
		)

		it.effect("saves no work for a start with no plate name", () =>
			Effect.gen(function* () {
				yield* emptyDatabase
				yield* started("print_started:two", Option.none())

				expect(yield* listActions({})).toEqual([])
			}),
		)

		it.effect("ends a due action once as too late when its print is not on the printer", () =>
			Effect.gen(function* () {
				yield* emptyDatabase
				yield* started("print_started:three")

				yield* runDueActions
				yield* runDueActions

				const action = yield* only

				expect(action).toMatchObject({ state: "too_late", attempts: 1, kind: "move_queue_entry" })
			}),
		)

		it.effect("waits before trying again, and takes back an action whose lock ran out", () =>
			Effect.gen(function* () {
				yield* emptyDatabase
				yield* started("print_started:four")
				const repository = yield* ActionRepository

				const [claimed] = yield* repository.claimDue(10, 0)
				const [taken] = yield* repository.claimDue(10, 120)
				const none = yield* repository.claimDue(10, 120)

				expect(claimed?.attempts).toBe(1)
				expect(taken?.attempts).toBe(2)
				expect(none).toEqual([])
			}),
		)

		it.effect("lets the owner retry an action that gave up, and skip one that waits", () =>
			Effect.gen(function* () {
				yield* emptyDatabase
				yield* started("print_started:five")
				const repository = yield* ActionRepository
				const [claimed] = yield* repository.claimDue(10, 120)

				if (claimed === undefined) return yield* Effect.die("nothing was claimed")

				yield* repository.finish(claimed.id, {
					state: "gave_up",
					nextAttemptAt: Option.none(),
					lastError: Option.some("the queue was locked"),
					result: Option.none(),
				})

				const retried = yield* retryAction({ id: claimed.id })

				expect(retried).toMatchObject({ state: "waiting", attempts: 0 })

				const skipped = yield* skipAction({ id: claimed.id })

				expect(skipped.state).toBe("cancelled")
				expect((yield* Effect.flip(retryAction({ id: claimed.id }))).message).toContain("cancelled")
			}),
		)

		it.effect("lists the facts of a print by the printer's id for it", () =>
			Effect.gen(function* () {
				yield* emptyDatabase
				yield* started("print_started:six")
				const repository = yield* ActionRepository

				const events = yield* repository.findEvents({
					printerJobId: PrinterJobId.make("print_started:six"),
				})

				expect(events.map((event) => event.kind)).toEqual(["print_started"])
			}),
		)
	})
})
