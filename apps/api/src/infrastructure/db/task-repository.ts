import { and, asc, eq, getColumns, isNotNull, isNull, type SQL, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import type { DesignId } from "../../domain/models/design"
import { Task, type TaskId } from "../../domain/models/task"
import {
	type NewTask,
	type TaskFilter,
	type TaskPatch,
	TaskRepository,
	type TaskState,
} from "../../domain/repositories/task-repository"
import { rowReaders, wrapDbError } from "./query"
import { designTable, taskTable } from "./schema"

const tasks = rowReaders(Task)

const inState: Record<TaskState, SQL | undefined> = {
	open: isNull(taskTable.doneAt),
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

		const findAll = (filter: TaskFilter) =>
			tasks.many(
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

		const findById = (id: TaskId) => tasks.first(selectTasks().where(eq(taskTable.id, id)))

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

		const insert = (task: NewTask) =>
			wrapDbError(
				db
					.insert(taskTable)
					.values({ ...task, designId: Option.getOrNull(task.designId), position: 0 })
					.pipe(Effect.asVoid),
			)

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (id: TaskId, patch: TaskPatch) =>
			wrapDbError(
				db
					.update(taskTable)
					.set({
						text: patch.text,
						who: patch.who,
						designId: patch.designId && Option.getOrNull(patch.designId),
						updatedAt: sql`now()`,
					})
					.where(eq(taskTable.id, id))
					.pipe(Effect.asVoid),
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
