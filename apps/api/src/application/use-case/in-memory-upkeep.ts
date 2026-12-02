import { Effect, Layer, Option } from "effect"
import { type UpkeepLogEntry, UpkeepTask } from "../../domain/models/upkeep"
import { UpkeepRepository } from "../../domain/repositories/upkeep-repository"

export const makeUpkeepStore = (
	tasks: ReadonlyArray<UpkeepTask> = [],
	log: ReadonlyArray<UpkeepLogEntry> = [],
) => ({ tasks: [...tasks], log: [...log] })

export const makeUpkeepLive = (store: ReturnType<typeof makeUpkeepStore>) =>
	Layer.succeed(UpkeepRepository, {
		findTasks: () => Effect.sync(() => [...store.tasks]),
		findTask: (id) =>
			Effect.sync(() => Option.fromUndefinedOr(store.tasks.find((task) => task.id === id))),
		insertTask: (task) =>
			Effect.sync(() => {
				store.tasks.push(new UpkeepTask({ ...task, createdAt: new Date(0) }))
			}),
		removeTask: (id) =>
			Effect.sync(() => {
				const kept = store.tasks.filter((task) => task.id !== id)

				store.tasks.splice(0, store.tasks.length, ...kept)
			}),
		findLog: () =>
			Effect.sync(() => store.log.toSorted((a, b) => b.doneAt.getTime() - a.doneAt.getTime())),
		insertLog: (entry) =>
			Effect.sync(() => {
				store.log.push(entry)
			}),
		removeLog: (id) =>
			Effect.sync(() => {
				const kept = store.log.filter((entry) => entry.id !== id)
				const removed = kept.length < store.log.length

				store.log.splice(0, store.log.length, ...kept)

				return removed
			}),
	})
