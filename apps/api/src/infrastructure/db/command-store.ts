import { and, desc, eq, isNotNull } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { PrintStart } from "../../domain/models/print-start"
import { PrinterCommand } from "../../domain/models/printer-command"
import { StudioJob } from "../../domain/models/studio-job"
import { isInProgress, PrintStarts, withRun } from "../../domain/services/print-starts"
import { PrinterCommands } from "../../domain/services/printer-commands"
import { StudioJobs } from "../../domain/services/studio-jobs"
import { wrapDbError } from "./query"
import { type CommandFamily, commandTable } from "./schema"

type Command = { readonly id: string; readonly requestedAt: Date }

// Each family keeps the record the API returns as JSON, and the open flag lets Postgres hold one waiting command per family.
const makeCommandStore = <A extends Command, I>(
	name: (typeof CommandFamily)[number],
	model: Schema.Codec<A, I>,
	isOpen: (command: A) => boolean,
	slotOf: (command: A) => Option.Option<string>,
) =>
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()
		const sql = yield* SqlClient.SqlClient
		const json = Schema.toCodecJson(model)
		const decode = Schema.decodeUnknownEffect(json)
		const decodeAll = Schema.decodeUnknownEffect(Schema.Array(json))
		const encode = Schema.encodeEffect(json)
		const inFamily = eq(commandTable.family, name)

		const latest = wrapDbError(
			db
				.select({ record: commandTable.record })
				.from(commandTable)
				.where(inFamily)
				.orderBy(desc(commandTable.requestedAt))
				.limit(1)
				.pipe(
					Effect.flatMap(([row]) =>
						row === undefined
							? Effect.succeedNone
							: decode(row.record).pipe(Effect.map(Option.some)),
					),
				),
		)

		const begin = (command: A) =>
			wrapDbError(
				encode(command).pipe(
					Effect.flatMap((record) =>
						db
							.insert(commandTable)
							.values({
								id: command.id,
								family: name,
								open: isOpen(command),
								slot: Option.getOrNull(slotOf(command)),
								record,
								requestedAt: command.requestedAt,
							})
							.onConflictDoNothing()
							.returning({ id: commandTable.id }),
					),
					Effect.map((inserted) => inserted.length === 1),
				),
			)

		const change = (id: string, changed: (open: A) => A) =>
			wrapDbError(
				sql.withTransaction(
					Effect.gen(function* () {
						const [row] = yield* db
							.select({ record: commandTable.record })
							.from(commandTable)
							.where(and(inFamily, eq(commandTable.id, id), eq(commandTable.open, true)))
							.for("update")

						if (row === undefined) return Option.none<A>()

						const next = changed(yield* decode(row.record))

						yield* db
							.update(commandTable)
							.set({ record: yield* encode(next), open: isOpen(next) })
							.where(eq(commandTable.id, id))

						return Option.some(next)
					}),
				),
			)

		// Changes the latest command of the family, whether or not it is still open, when changed gives a new record.
		const changeLatest = (id: string, changed: (latest: A) => Option.Option<A>) =>
			wrapDbError(
				sql.withTransaction(
					Effect.gen(function* () {
						const [row] = yield* db
							.select({ id: commandTable.id, record: commandTable.record })
							.from(commandTable)
							.where(inFamily)
							.orderBy(desc(commandTable.requestedAt))
							.limit(1)
							.for("update")

						if (row === undefined || row.id !== id) return Option.none<A>()

						const next = changed(yield* decode(row.record))

						if (Option.isNone(next)) return next

						yield* db
							.update(commandTable)
							.set({ record: yield* encode(next.value), open: isOpen(next.value) })
							.where(eq(commandTable.id, id))

						return next
					}),
				),
			)

		// The latest command of each slot, ordered by slot, as Postgres orders the slot names.
		const latestBySlot = wrapDbError(
			db
				.selectDistinctOn([commandTable.slot], { record: commandTable.record })
				.from(commandTable)
				.where(and(inFamily, isNotNull(commandTable.slot)))
				.orderBy(commandTable.slot, desc(commandTable.requestedAt))
				.pipe(Effect.flatMap((rows) => decodeAll(rows.map(({ record }) => record)))),
		)

		return { latest, begin, change, changeLatest, latestBySlot }
	})

const noSlot = () => Option.none<string>()

export const StudioJobsLive = Layer.effect(
	StudioJobs,
	makeCommandStore(
		"studio-job",
		StudioJob,
		(job) => job.state === "pending",
		(job) => job.slot,
	).pipe(
		Effect.map(({ latest, begin, change, latestBySlot }) =>
			StudioJobs.of({ latest, slotWrites: latestBySlot, begin, settle: change }),
		),
	),
)

export const PrinterCommandsLive = Layer.effect(
	PrinterCommands,
	makeCommandStore(
		"printer-command",
		PrinterCommand,
		(command) => command.state === "pending",
		noSlot,
	).pipe(
		Effect.map(({ latest, begin, change }) =>
			PrinterCommands.of({ latest, begin, settle: change }),
		),
	),
)

export const PrintStartsLive = Layer.effect(
	PrintStarts,
	makeCommandStore("print-start", PrintStart, isInProgress, noSlot).pipe(
		Effect.map(({ latest, begin, change, changeLatest }) =>
			PrintStarts.of({
				latest,
				begin,
				update: change,
				linkRun: (id, firstSeenAt, at) =>
					changeLatest(id, (start) =>
						Option.isSome(start.runFirstSeenAt)
							? Option.none()
							: Option.some(withRun(start, firstSeenAt, at)),
					),
			}),
		),
	),
)
