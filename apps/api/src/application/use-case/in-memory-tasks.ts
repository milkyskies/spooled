import { Effect, Layer, Option, Ref } from "effect"
import type { Design } from "../../domain/models/design"
import type { PlateRecord } from "../../domain/models/plate"
import type { PlateId } from "../../domain/models/plate-id"
import { Task, type TaskId } from "../../domain/models/task"
import { DesignRepository } from "../../domain/repositories/design-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { type TaskPatch, TaskRepository } from "../../domain/repositories/task-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"

export const newTaskId = (count: number) =>
	`01902d4e-7a1c-7c3f-bf2a-${count.toString().padStart(12, "0")}`

// The transactor puts the tasks back when its effect fails, the way the database rolls a transaction back.
export const makeTasksLive = (
	designs: ReadonlyArray<Design>,
	stored: ReadonlyArray<Task>,
	plates: ReadonlyArray<PlateRecord> = [],
) => {
	const rows = Ref.makeUnsafe<ReadonlyArray<Task>>(stored)
	let made = 0

	const designOf = (designId: Option.Option<string>) =>
		Option.flatMap(designId, (id) =>
			Option.fromUndefinedOr(designs.find((design) => design.id === id)),
		)

	const inDesign = (designId: Option.Option<string>) => {
		const design = designOf(designId)

		return {
			designSlug: Option.map(design, (entry) => entry.slug),
			designName: Option.map(design, (entry) => entry.name),
		}
	}

	const waiting = (plateIds: ReadonlyArray<PlateId>) =>
		plates
			.filter((plate) => plateIds.includes(plate.id))
			.map(({ id, name, designSlug }) => ({ id, name, designSlug }))

	const change = (id: TaskId, to: (task: Task) => Task) =>
		Ref.update(rows, (tasks) => tasks.map((task) => (task.id === id ? to(task) : task)))

	const withPatch = (task: Task, patch: TaskPatch) =>
		new Task({
			...task,
			...(patch.text !== undefined && { text: patch.text }),
			...(patch.who && { who: patch.who }),
			...(patch.designId && inDesign(patch.designId)),
			...(patch.waitingFor && { waitingFor: patch.waitingFor }),
			...(patch.neededBeforePlateIds && {
				neededBeforePlates: waiting(patch.neededBeforePlateIds),
			}),
		})

	const inOrder = Ref.get(rows).pipe(
		Effect.map((tasks) => tasks.toSorted((left, right) => left.position - right.position)),
	)

	return Layer.mergeAll(
		Layer.succeed(TaskRepository, {
			lock: () => Effect.void,
			findAll: () => inOrder,
			findById: (id) =>
				Ref.get(rows).pipe(
					Effect.map((tasks) => Option.fromUndefinedOr(tasks.find((task) => task.id === id))),
				),
			findOrder: (designId) =>
				inOrder.pipe(
					Effect.map((tasks) =>
						tasks
							.filter(
								(task) =>
									Option.getOrNull(task.designSlug) ===
									Option.getOrNull(inDesign(designId).designSlug),
							)
							.map((task) => task.id),
					),
				),
			insert: (task) =>
				Ref.update(rows, (tasks) => [
					...tasks,
					new Task({
						id: task.id,
						text: task.text,
						who: task.who,
						...inDesign(task.designId),
						doneAt: Option.none(),
						waitingFor: task.waitingFor,
						position: 0,
						neededBeforePlates: waiting(task.neededBeforePlateIds),
						createdAt: new Date(0),
						updatedAt: new Date(0),
					}),
				]),
			update: (id, patch) => change(id, (task) => withPatch(task, patch)),
			setOrder: (ids) =>
				Ref.update(rows, (tasks) =>
					tasks.map((task) =>
						ids.includes(task.id) ? new Task({ ...task, position: ids.indexOf(task.id) }) : task,
					),
				),
			complete: (id) =>
				change(
					id,
					(task) =>
						new Task({ ...task, doneAt: Option.orElseSome(task.doneAt, () => new Date(0)) }),
				),
			reopen: (id) => change(id, (task) => new Task({ ...task, doneAt: Option.none() })),
			remove: (id) => Ref.update(rows, (tasks) => tasks.filter((task) => task.id !== id)),
		}),
		Layer.succeed(DesignRepository, {
			findAll: () => Effect.succeed(designs),
			findBySlug: (slug) =>
				Effect.succeed(Option.fromUndefinedOr(designs.find((design) => design.slug === slug))),
			insert: () => Effect.die("not used"),
			update: () => Effect.die("not used"),
		}),
		Layer.succeed(PlateRepository, {
			findAll: () => Effect.succeed(plates),
			findById: () => Effect.die("not used"),
			insert: () => Effect.die("not used"),
			update: () => Effect.die("not used"),
			remove: () => Effect.die("not used"),
			hasPrintJobs: () => Effect.die("not used"),
			hasQueueEntries: () => Effect.die("not used"),
		}),
		Layer.succeed(Transactor, {
			run: (effect) =>
				Ref.get(rows).pipe(
					Effect.flatMap((before) => effect.pipe(Effect.tapError(() => Ref.set(rows, before)))),
				),
		}),
		Layer.succeed(IdGenerator, {
			nextId: () =>
				Effect.sync(() => {
					made += 1

					return newTaskId(made)
				}),
		}),
	)
}
