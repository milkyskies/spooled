import { ArrowDown, ArrowUp } from "lucide-react"
import { TaskForm } from "@/features/shared/components/task-form"
import { samePlates } from "@/features/shared/needed-before"
import { problemText } from "@/features/shared/problem-text"
import { type MoveDirection, moveTarget } from "@/features/shared/task-list"
import { Button } from "@/features/shared/ui/button"
import type { Task } from "@/models/task"
import type { TaskValues } from "@/services/api/task/use-create-task"
import { useUpdateTask } from "@/services/api/task/use-update-task"

interface EditTaskProps {
	task: Task
	// Every task of the same design, and those of them on screen.
	designTasks: ReadonlyArray<Task>
	shown: ReadonlyArray<Task>
	onClose: () => void
}

const moves = [
	{ direction: "up", label: "Move up", icon: ArrowUp },
	{ direction: "down", label: "Move down", icon: ArrowDown },
] as const

export function EditTask(props: EditTaskProps) {
	const update = useUpdateTask()

	const linked = props.task.neededBeforePlates.map((plate) => plate.id)

	const save = ({ neededBeforePlateIds, waitingFor, ...values }: TaskValues) => {
		// Untouched links are not sent, so a link an agent adds meanwhile is not taken away.
		const links = samePlates(neededBeforePlateIds, linked) ? {} : { neededBeforePlateIds }

		update.mutate(
			{ id: props.task.id, values, waitingFor: waitingFor ?? null, ...links },
			{ onSuccess: props.onClose },
		)
	}

	const target = (direction: MoveDirection) =>
		moveTarget(props.designTasks, props.shown, props.task.id, direction)

	const move = (direction: MoveDirection) => {
		const beforeTaskId = target(direction)

		if (beforeTaskId === undefined || update.isPending) return

		update.mutate({ id: props.task.id, beforeTaskId })
	}

	return (
		<TaskForm
			start={{
				text: props.task.text,
				who: props.task.who,
				designSlug: props.task.designSlug,
				waitingFor: props.task.waitingFor,
				neededBeforePlateIds: linked,
			}}
			submitLabel="Save"
			cancelLabel="Close"
			busy={update.isPending}
			problem={update.isError ? problemText("The task was not changed", update.error) : undefined}
			onSubmit={save}
			onCancel={props.onClose}
		>
			<div className="grid grid-cols-2 gap-2">
				{moves.map((entry) => (
					<Button
						key={entry.direction}
						variant="outline"
						disabled={update.isPending || target(entry.direction) === undefined}
						onClick={() => move(entry.direction)}
					>
						<entry.icon aria-hidden />
						{entry.label}
					</Button>
				))}
			</div>
		</TaskForm>
	)
}
