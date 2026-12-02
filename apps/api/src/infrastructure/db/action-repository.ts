import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { Action } from "../../domain/models/action"
import { PrintEvent } from "../../domain/models/print-event"
import { ActionRepository } from "../../domain/repositories/action-repository"
import { rowReaders, wrapDbError } from "./query"
import { actionTable, printEventTable, runningPrintTable } from "./schema"

const actions = rowReaders(Action)
const events = rowReaders(PrintEvent)

export const ActionRepositoryLive = Layer.effect(
	ActionRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const saveEvent: ActionRepository["Service"]["saveEvent"] = (event, newActions) =>
			wrapDbError(
				Effect.gen(function* () {
					const inserted = yield* db
						.insert(printEventTable)
						.values({
							id: event.id,
							kind: event.kind,
							key: event.key,
							printerJobId: Option.getOrNull(event.printerJobId),
							printJobId: Option.getOrNull(event.printJobId),
							plateName: Option.getOrNull(event.plateName),
							occurredAt: event.occurredAt,
						})
						.onConflictDoNothing({ target: printEventTable.key })
						.returning({ id: printEventTable.id })

					if (inserted.length === 0) return false

					// Drizzle rejects an insert with no rows.
					if (newActions.length > 0) {
						yield* db.insert(actionTable).values(
							newActions.map((action) => ({
								id: action.id,
								eventId: event.id,
								kind: action.kind,
								subject: action.subject,
							})),
						)
					}

					return true
				}),
			)

		const claimDue: ActionRepository["Service"]["claimDue"] = (limit, lockSeconds) =>
			actions.many(
				db
					.update(actionTable)
					.set({
						state: "running",
						attempts: sql`${actionTable.attempts} + 1`,
						lockedUntil: sql`now() + make_interval(secs => ${lockSeconds})`,
						updatedAt: sql`now()`,
					})
					.where(
						inArray(
							actionTable.id,
							sql`(
								select ${actionTable.id} from ${actionTable}
								where (${actionTable.state} in ('waiting', 'trying_again')
									and coalesce(${actionTable.nextAttemptAt}, now()) <= now())
									or (${actionTable.state} = 'running' and ${actionTable.lockedUntil} < now())
								order by ${actionTable.createdAt}
								limit ${limit}
								for update skip locked
							)`,
						),
					)
					.returning(),
			)

		const finish: ActionRepository["Service"]["finish"] = (id, outcome) =>
			wrapDbError(
				db
					.update(actionTable)
					.set({
						// A cancelled action that failed stays cancelled.
						state: sql`case when ${actionTable.state} = 'cancelled' and ${outcome.state}::text <> 'done' then 'cancelled' else ${outcome.state}::text end`,
						nextAttemptAt: Option.getOrNull(outcome.nextAttemptAt),
						lastError: Option.getOrNull(outcome.lastError),
						result: Option.getOrNull(outcome.result),
						lockedUntil: null,
						updatedAt: sql`now()`,
					})
					.where(and(eq(actionTable.id, id), inArray(actionTable.state, ["running", "cancelled"]))),
			).pipe(Effect.asVoid)

		const findAll: ActionRepository["Service"]["findAll"] = ({ states }) =>
			actions.many(
				db
					.select()
					.from(actionTable)
					.where(states === undefined ? undefined : inArray(actionTable.state, [...states]))
					.orderBy(desc(actionTable.createdAt), desc(actionTable.id)),
			)

		const findById: ActionRepository["Service"]["findById"] = (id) =>
			actions.first(db.select().from(actionTable).where(eq(actionTable.id, id)))

		const reopen: ActionRepository["Service"]["reopen"] = (id) =>
			actions.first(
				db
					.update(actionTable)
					.set({
						state: "waiting",
						attempts: 0,
						nextAttemptAt: null,
						lastError: null,
						lockedUntil: null,
						updatedAt: sql`now()`,
					})
					.where(and(eq(actionTable.id, id), inArray(actionTable.state, ["gave_up", "too_late"])))
					.returning(),
			)

		const cancel: ActionRepository["Service"]["cancel"] = (id) =>
			actions.first(
				db
					.update(actionTable)
					.set({ state: "cancelled", lockedUntil: null, updatedAt: sql`now()` })
					.where(
						and(
							eq(actionTable.id, id),
							inArray(actionTable.state, [
								"waiting",
								"trying_again",
								"running",
								"gave_up",
								"too_late",
							]),
						),
					)
					.returning(),
			)

		const findEvents: ActionRepository["Service"]["findEvents"] = ({ printerJobId, printJobId }) =>
			events.many(
				db
					.select()
					.from(printEventTable)
					.where(
						or(
							printerJobId === undefined
								? undefined
								: eq(printEventTable.printerJobId, printerJobId),
							printJobId === undefined ? undefined : eq(printEventTable.printJobId, printJobId),
						),
					)
					.orderBy(asc(printEventTable.occurredAt), asc(printEventTable.id)),
			)

		const printIsOver: ActionRepository["Service"]["printIsOver"] = (eventId) =>
			Effect.gen(function* () {
				const started = yield* events.first(
					db.select().from(printEventTable).where(eq(printEventTable.id, eventId)),
				)

				if (Option.isNone(started)) return true

				const firstSeenAt = started.value.occurredAt
				const ended = yield* wrapDbError(
					db
						.select({ id: printEventTable.id })
						.from(printEventTable)
						.where(eq(printEventTable.key, `print_ended:${firstSeenAt.toISOString()}`))
						.limit(1),
				)
				const onPrinter = yield* wrapDbError(
					db
						.select({ firstSeenAt: runningPrintTable.firstSeenAt })
						.from(runningPrintTable)
						.where(
							and(eq(runningPrintTable.firstSeenAt, firstSeenAt), isNull(runningPrintTable.ended)),
						)
						.limit(1),
				)

				return ended.length > 0 || onPrinter.length === 0
			})

		return ActionRepository.of({
			saveEvent,
			claimDue,
			finish,
			findAll,
			findById,
			reopen,
			cancel,
			printIsOver,
			findEvents,
		})
	}),
)
