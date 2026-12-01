import { and, asc, eq, isNull, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Array as Arr, Effect, Layer, Option, Schema } from "effect"
import { PrintSetup } from "../../domain/models/print-setup"
import { EndedRun, RunningPrint, RunRecord } from "../../domain/models/running-print"
import {
	type NewRunningPrint,
	RunningPrintRepository,
} from "../../domain/repositories/running-print-repository"
import { wrapDbError } from "./query"
import { runningPrintTable } from "./schema"

const runColumn = Schema.toCodecJson(RunRecord)
const setupColumn = Schema.toCodecJson(PrintSetup)
const slotsColumn = Schema.toCodecJson(RunningPrint.fields.startSlots)
const endedColumn = Schema.toCodecJson(EndedRun)

const Row = Schema.Struct({
	run: runColumn,
	setup: setupColumn,
	startSlots: slotsColumn,
	queueStarted: Schema.Boolean,
	ended: Schema.OptionFromNullOr(endedColumn),
	attempts: Schema.Int,
	nextAttemptAt: Schema.OptionFromNullOr(Schema.Date),
	lastError: Schema.OptionFromNullOr(Schema.String),
	updatedAt: Schema.Date,
})

const decodeRow = Schema.decodeUnknownEffect(Row)

// One row that cannot be read is logged and left in the table, so it does not hide the other prints.
const readRow = (row: typeof runningPrintTable.$inferSelect) =>
	decodeRow(row).pipe(
		Effect.asSome,
		Effect.catch((error) =>
			Effect.logError("A stored running print cannot be read", row.firstSeenAt, error).pipe(
				Effect.as(Option.none<RunningPrint>()),
			),
		),
	)

const columnsOf = ({ run, setup, startSlots }: NewRunningPrint) =>
	Effect.all({
		run: Schema.encodeEffect(runColumn)(run),
		setup: Schema.encodeEffect(setupColumn)(setup),
		startSlots: Schema.encodeEffect(slotsColumn)(startSlots),
	}).pipe(Effect.map((columns) => ({ firstSeenAt: run.firstSeenAt, ...columns })))

export const RunningPrintRepositoryLive = Layer.effect(
	RunningPrintRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const named = (firstSeenAt: Date) => eq(runningPrintTable.firstSeenAt, firstSeenAt)

		const stillRunning = (firstSeenAt: Date) =>
			and(named(firstSeenAt), isNull(runningPrintTable.ended))

		const findAll = () =>
			wrapDbError(
				db
					.select()
					.from(runningPrintTable)
					.orderBy(asc(runningPrintTable.firstSeenAt))
					.pipe(Effect.flatMap(Effect.forEach(readRow)), Effect.map(Arr.getSomes)),
			)

		const insert = (print: NewRunningPrint) =>
			wrapDbError(
				columnsOf(print).pipe(
					Effect.flatMap((columns) =>
						db.insert(runningPrintTable).values(columns).onConflictDoNothing(),
					),
				),
			).pipe(Effect.asVoid)

		const update = (run: RunRecord) =>
			wrapDbError(
				Schema.encodeEffect(runColumn)(run).pipe(
					Effect.flatMap((encoded) =>
						db
							.update(runningPrintTable)
							.set({ run: encoded, updatedAt: sql`now()` })
							.where(stillRunning(run.firstSeenAt)),
					),
				),
			).pipe(Effect.asVoid)

		const saveFirstLayer: RunningPrintRepository["Service"]["saveFirstLayer"] = ({ run, setup }) =>
			wrapDbError(
				Effect.all({
					run: Schema.encodeEffect(runColumn)(run),
					setup: Schema.encodeEffect(setupColumn)(setup),
				}).pipe(
					Effect.flatMap((columns) =>
						db
							.update(runningPrintTable)
							.set({ ...columns, updatedAt: sql`now()` })
							.where(stillRunning(run.firstSeenAt)),
					),
				),
			).pipe(Effect.asVoid)

		const saveEnd = (print: NewRunningPrint, ended: EndedRun) =>
			wrapDbError(
				Effect.all([columnsOf(print), Schema.encodeEffect(endedColumn)(ended)]).pipe(
					Effect.flatMap(([columns, encoded]) =>
						db
							.insert(runningPrintTable)
							// A run first stored at its end has no queue entry left to move to printing.
							.values({ ...columns, ended: encoded, queueStarted: true })
							.onConflictDoUpdate({
								target: runningPrintTable.firstSeenAt,
								set: { run: columns.run, ended: encoded, updatedAt: sql`now()` },
								setWhere: isNull(runningPrintTable.ended),
							}),
					),
				),
			).pipe(Effect.asVoid)

		const markQueueStarted = (firstSeenAt: Date) =>
			wrapDbError(
				db
					.update(runningPrintTable)
					.set({ queueStarted: true, updatedAt: sql`now()` })
					.where(named(firstSeenAt)),
			).pipe(Effect.asVoid)

		const recordFailure: RunningPrintRepository["Service"]["recordFailure"] = (
			firstSeenAt,
			{ attempts, nextAttemptAt, lastError },
		) =>
			wrapDbError(
				db
					.update(runningPrintTable)
					.set({
						attempts,
						nextAttemptAt: Option.getOrNull(nextAttemptAt),
						lastError,
						updatedAt: sql`now()`,
					})
					.where(named(firstSeenAt)),
			).pipe(Effect.asVoid)

		const remove = (firstSeenAt: Date) =>
			wrapDbError(db.delete(runningPrintTable).where(named(firstSeenAt))).pipe(Effect.asVoid)

		return RunningPrintRepository.of({
			findAll,
			insert,
			update,
			saveFirstLayer,
			saveEnd,
			markQueueStarted,
			recordFailure,
			remove,
		})
	}),
)
