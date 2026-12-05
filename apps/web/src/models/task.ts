import { Data } from "effect"
import type { TaskEncoded } from "@/services/api/_generated/spooled"

export type TaskWho = TaskEncoded["who"]

export type NeededBeforePlate = TaskEncoded["neededBeforePlates"][number]

export class Task extends Data.Class<{
	readonly id: string
	readonly designSlug: string | undefined
	readonly designName: string | undefined
	readonly text: string
	readonly who: TaskWho
	readonly doneAt: string | undefined
	// What an open task waits for before it can be done. It stays out of the open list until then.
	readonly waitingFor: string | undefined
	readonly neededBeforePlates: ReadonlyArray<NeededBeforePlate>
	readonly createdAt: string
}> {
	static fromApi(dto: TaskEncoded): Task {
		return new Task({
			id: dto.id,
			designSlug: dto.designSlug ?? undefined,
			designName: dto.designName ?? undefined,
			text: dto.text,
			who: dto.who,
			doneAt: dto.doneAt ?? undefined,
			waitingFor: dto.waitingFor ?? undefined,
			neededBeforePlates: dto.neededBeforePlates,
			createdAt: dto.createdAt,
		})
	}
}

// The owner wants the task to be done, or open again.
export class TaskTick extends Data.Class<{
	readonly id: string
	readonly done: boolean
}> {}
