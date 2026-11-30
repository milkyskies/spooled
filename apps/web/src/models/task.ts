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
	readonly neededBeforePlates: ReadonlyArray<NeededBeforePlate>
}> {
	static fromApi(dto: TaskEncoded): Task {
		return new Task({
			id: dto.id,
			designSlug: dto.designSlug ?? undefined,
			designName: dto.designName ?? undefined,
			text: dto.text,
			who: dto.who,
			doneAt: dto.doneAt ?? undefined,
			neededBeforePlates: dto.neededBeforePlates,
		})
	}
}

// The owner wants the task to be done, or open again.
export class TaskTick extends Data.Class<{
	readonly id: string
	readonly done: boolean
}> {}
