import { desc, eq } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema } from "effect"
import { BedId } from "../../domain/models/bed"
import { NozzleId } from "../../domain/models/nozzle"
import {
	IntervalHours,
	UpkeepLogEntry,
	UpkeepOwner,
	UpkeepOwnerKind,
	UpkeepTask,
	UpkeepTaskId,
} from "../../domain/models/upkeep"
import { Name, NonBlankText } from "../../domain/models/values"
import { type NewUpkeepTask, UpkeepRepository } from "../../domain/repositories/upkeep-repository"
import { rowReaders, wrapDbError } from "./query"
import { upkeepLogTable, upkeepTaskTable } from "./schema"

const TaskRow = Schema.Struct({
	id: UpkeepTaskId,
	name: Name,
	note: Schema.NullOr(NonBlankText),
	ownerKind: UpkeepOwnerKind,
	nozzleId: Schema.NullOr(NozzleId),
	bedId: Schema.NullOr(BedId),
	intervalHours: Schema.NullOr(IntervalHours),
	intervalSource: Schema.NullOr(NonBlankText),
	createdAt: Schema.Date,
})

const taskRows = rowReaders(TaskRow)
const logRows = rowReaders(UpkeepLogEntry)

const ownerOf = (row: typeof TaskRow.Type): UpkeepOwner => {
	if (row.ownerKind === "nozzle" && row.nozzleId !== null) {
		return UpkeepOwner.cases.Nozzle.make({ nozzleId: row.nozzleId })
	}

	if (row.ownerKind === "bed" && row.bedId !== null) {
		return UpkeepOwner.cases.Bed.make({ bedId: row.bedId })
	}

	return UpkeepOwner.cases.Printer.make({})
}

const toTask = (row: typeof TaskRow.Type) =>
	new UpkeepTask({
		id: row.id,
		name: row.name,
		note: Option.fromNullOr(row.note),
		owner: ownerOf(row),
		intervalHours: Option.fromNullOr(row.intervalHours),
		intervalSource: Option.fromNullOr(row.intervalSource),
		createdAt: row.createdAt,
	})

const toRow = (task: NewUpkeepTask) => ({
	id: task.id,
	name: task.name,
	note: Option.getOrNull(task.note),
	ownerKind:
		task.owner._tag === "Printer" ? "printer" : task.owner._tag === "Nozzle" ? "nozzle" : "bed",
	nozzleId: task.owner._tag === "Nozzle" ? task.owner.nozzleId : null,
	bedId: task.owner._tag === "Bed" ? task.owner.bedId : null,
	intervalHours: Option.getOrNull(task.intervalHours),
	intervalSource: Option.getOrNull(task.intervalSource),
})

export const UpkeepRepositoryLive = Layer.effect(
	UpkeepRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findTasks = () =>
			taskRows
				.many(db.select().from(upkeepTaskTable).orderBy(upkeepTaskTable.createdAt))
				.pipe(Effect.map((rows) => rows.map(toTask)))

		const findTask = (id: UpkeepTaskId) =>
			taskRows
				.first(db.select().from(upkeepTaskTable).where(eq(upkeepTaskTable.id, id)))
				.pipe(Effect.map(Option.map(toTask)))

		const insertTask = (task: NewUpkeepTask) =>
			wrapDbError(db.insert(upkeepTaskTable).values(toRow(task)).pipe(Effect.asVoid))

		const removeTask = (id: UpkeepTaskId) =>
			wrapDbError(db.delete(upkeepTaskTable).where(eq(upkeepTaskTable.id, id)).pipe(Effect.asVoid))

		const findLog = () =>
			logRows.many(db.select().from(upkeepLogTable).orderBy(desc(upkeepLogTable.doneAt)))

		const insertLog = (entry: UpkeepLogEntry) =>
			wrapDbError(
				db
					.insert(upkeepLogTable)
					.values({
						id: entry.id,
						taskId: Option.getOrNull(entry.taskId),
						taskName: entry.taskName,
						ownerName: entry.ownerName,
						doneAt: entry.doneAt,
						minutesAtDone: entry.minutesAtDone,
						comment: Option.getOrNull(entry.comment),
						doneBy: entry.doneBy,
					})
					.pipe(Effect.asVoid),
			)

		const removeLog = (id: UpkeepLogEntry["id"]) =>
			wrapDbError(
				db
					.delete(upkeepLogTable)
					.where(eq(upkeepLogTable.id, id))
					.returning({ id: upkeepLogTable.id })
					.pipe(Effect.map((rows) => rows.length > 0)),
			)

		return UpkeepRepository.of({
			findTasks,
			findTask,
			insertTask,
			removeTask,
			findLog,
			insertLog,
			removeLog,
		})
	}),
)
