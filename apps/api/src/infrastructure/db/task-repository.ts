import { and, asc, eq, getColumns, inArray, isNotNull, isNull, type SQL, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema, Struct } from "effect"
import type { DesignId } from "../../domain/models/design"
import type { PlateId } from "../../domain/models/plate-id"
import { Task, TaskId, WaitingPlate } from "../../domain/models/task"
import {
	type NewTask,
	type TaskFilter,
	type TaskPatch,
	TaskRepository,
	type TaskState,
} from "../../domain/repositories/task-repository"
import { rowReaders, wrapDbError } from "./query"
import { designTable, plateTable, taskNeededBeforePlateTable, taskTable } from "./schema"

const TaskRow = Schema.Struct(Struct.omit(Task.fields, ["neededBeforePlates"]))

const tasks = rowReaders(TaskRow)
const waitingPlates = rowReaders(Schema.Struct({ taskId: TaskId, ...WaitingPlate.fields }))

const inState: Record<TaskState, SQL | undefined> = {
	open: and(isNull(taskTable.doneAt), isNull(taskTable.waitingFor)),
	waiting: and(isNull(taskTable.doneAt), isNotNull(taskTable.waitingFor)),
	unfinished: isNull(taskTable.doneAt),
	done: isNotNull(taskTable.doneAt),
	all: undefined,
}

export const TaskRepositoryLive = Layer.effect(
	TaskRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		// An advisory lock covers a design with no tasks yet, which row locks cannot.
		const lock = () =>
			wrapDbError(
				db.execute(sql`select pg_advisory_xact_lock(hashtext('task_order'))`).pipe(Effect.asVoid),
			)

		const selectTasks = () =>
			db
				.select({
					...getColumns(taskTable),
					designSlug: designTable.slug,
					designName: designTable.name,
				})
				.from(taskTable)
				.leftJoin(designTable, eq(taskTable.designId, designTable.id))

		const withWaitingPlates = (found: ReadonlyArray<typeof TaskRow.Type>) =>
			Effect.gen(function* () {
				const links = yield* waitingPlates.many(
					db
						.select({
							taskId: taskNeededBeforePlateTable.taskId,
							id: plateTable.id,
							name: plateTable.name,
							designSlug: designTable.slug,
						})
						.from(taskNeededBeforePlateTable)
						.innerJoin(plateTable, eq(taskNeededBeforePlateTable.plateId, plateTable.id))
						.innerJoin(designTable, eq(plateTable.designId, designTable.id))
						.where(
							inArray(
								taskNeededBeforePlateTable.taskId,
								found.map((task) => task.id),
							),
						)
						.orderBy(asc(designTable.slug), asc(plateTable.name)),
				)

				return found.map(
					(task) =>
						new Task({
							...task,
							neededBeforePlates: links
								.filter((link) => link.taskId === task.id)
								.map(Struct.omit(["taskId"])),
						}),
				)
			})

		const findAll = (filter: TaskFilter) =>
			tasks
				.many(
					selectTasks()
						.where(
							and(
								filter.designSlug && eq(designTable.slug, filter.designSlug),
								filter.who && eq(taskTable.who, filter.who),
								inState[filter.state],
							),
						)
						// Postgres sorts nulls last, so the tasks of no design come after every design's.
						.orderBy(
							asc(sql`lower(${designTable.name})`),
							asc(designTable.slug),
							asc(taskTable.position),
							asc(taskTable.id),
						),
				)
				.pipe(Effect.flatMap(withWaitingPlates))

		const findById = (id: TaskId) =>
			tasks.many(selectTasks().where(eq(taskTable.id, id))).pipe(
				Effect.flatMap(withWaitingPlates),
				Effect.map((found) => Option.fromNullishOr(found[0])),
			)

		const findOrder = (designId: Option.Option<DesignId>) =>
			tasks
				.many(
					selectTasks()
						.where(
							Option.match(designId, {
								onNone: () => isNull(taskTable.designId),
								onSome: (id) => eq(taskTable.designId, id),
							}),
						)
						.orderBy(asc(taskTable.position), asc(taskTable.id)),
				)
				.pipe(Effect.map((found) => found.map((task) => task.id)))

		// Drizzle rejects an insert with no rows.
		const insertWaitingPlates = (taskId: TaskId, plateIds: ReadonlyArray<PlateId>) =>
			plateIds.length === 0
				? Effect.void
				: db
						.insert(taskNeededBeforePlateTable)
						.values(plateIds.map((plateId) => ({ taskId, plateId })))

		const insert = ({ neededBeforePlateIds, ...task }: NewTask) =>
			wrapDbError(
				Effect.gen(function* () {
					yield* db.insert(taskTable).values({
						...task,
						designId: Option.getOrNull(task.designId),
						waitingFor: Option.getOrNull(task.waitingFor),
						position: 0,
					})
					yield* insertWaitingPlates(task.id, neededBeforePlateIds)
				}),
			)

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (id: TaskId, patch: TaskPatch) =>
			wrapDbError(
				Effect.gen(function* () {
					yield* db
						.update(taskTable)
						.set({
							text: patch.text,
							who: patch.who,
							designId: patch.designId && Option.getOrNull(patch.designId),
							waitingFor: patch.waitingFor && Option.getOrNull(patch.waitingFor),
							updatedAt: sql`now()`,
						})
						.where(eq(taskTable.id, id))

					if (patch.neededBeforePlateIds !== undefined) {
						yield* db
							.delete(taskNeededBeforePlateTable)
							.where(eq(taskNeededBeforePlateTable.taskId, id))
						yield* insertWaitingPlates(id, patch.neededBeforePlateIds)
					}
				}),
			)

		// A task that moves along because of another keeps its updatedAt.
		const setOrder = (ids: ReadonlyArray<TaskId>) => {
			const ordered = sql`array[${sql.join(
				ids.map((id) => sql`${id}`),
				sql`, `,
			)}]::uuid[]`
			const position = sql`array_position(${ordered}, ${taskTable.id}) - 1`

			return wrapDbError(
				db
					.update(taskTable)
					.set({ position })
					.where(sql`${taskTable.id} = any(${ordered}) and ${taskTable.position} <> ${position}`)
					.pipe(Effect.asVoid),
			)
		}

		const complete = (id: TaskId) =>
			wrapDbError(
				db
					.update(taskTable)
					.set({ doneAt: sql`now()`, updatedAt: sql`now()` })
					.where(and(eq(taskTable.id, id), isNull(taskTable.doneAt)))
					.pipe(Effect.asVoid),
			)

		const reopen = (id: TaskId) =>
			wrapDbError(
				db
					.update(taskTable)
					.set({ doneAt: null, updatedAt: sql`now()` })
					.where(and(eq(taskTable.id, id), isNotNull(taskTable.doneAt)))
					.pipe(Effect.asVoid),
			)

		const remove = (id: TaskId) =>
			wrapDbError(db.delete(taskTable).where(eq(taskTable.id, id)).pipe(Effect.asVoid))

		return TaskRepository.of({
			lock,
			findAll,
			findById,
			findOrder,
			insert,
			update,
			setOrder,
			complete,
			reopen,
			remove,
		})
	}),
)
