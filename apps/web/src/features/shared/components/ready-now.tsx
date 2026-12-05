import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { cn } from "@/lib/utils"
import type { Task } from "@/models/task"
import { useUpdateTask } from "@/services/api/task/use-update-task"

interface ReadyNowProps {
	task: Task
	variant?: "default" | "outline"
	// The table's rows take the small size, where the arrow keys and a mouse do the work.
	size?: "default" | "sm"
	className?: string
}

// Clears what the task waits for, which puts it back in the open list.
export function ReadyNow(props: ReadyNowProps) {
	const update = useUpdateTask()

	return (
		<span className={cn("flex flex-col items-start gap-1", props.className)}>
			<Button
				variant={props.variant ?? "outline"}
				size={props.size ?? "default"}
				disabled={update.isPending}
				onClick={(event) => {
					event.stopPropagation()
					update.mutate({ id: props.task.id, waitingFor: null })
				}}
			>
				Ready now
			</Button>
			{update.isError && (
				<span role="alert" className="text-xs font-medium text-late">
					{problemText("The task still waits", update.error)}
				</span>
			)}
		</span>
	)
}
