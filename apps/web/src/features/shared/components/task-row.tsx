import { Pencil } from "lucide-react"
import { useState } from "react"
import { EditTask } from "@/features/shared/components/edit-task"
import { NeededBefore } from "@/features/shared/components/needed-before"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { Checkbox } from "@/features/shared/ui/checkbox"
import type { FailedTick } from "@/features/shared/use-task-ticks"
import { formatDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Task } from "@/models/task"

interface TaskRowProps {
	task: Task
	designTasks: ReadonlyArray<Task>
	shown: ReadonlyArray<Task>
	showWho: boolean
	// A finished task away from its list, where its place says nothing about its design.
	archived?: boolean
	showDesign?: boolean
	failed: FailedTick | undefined
	onToggle: (task: Task) => void
}

export const failedTickWording = (failed: FailedTick) =>
	problemText(
		failed.done ? "The task was not marked done" : "The task was not opened again",
		failed.error,
	)

export function TaskRow(props: TaskRowProps) {
	const [editing, setEditing] = useState(false)
	const task = props.task
	const done = task.doneAt !== undefined

	const details = [
		props.showWho && task.who === "agent" && "Agent",
		props.showDesign && (task.designName ?? "No design"),
		props.archived && task.doneAt && `Done ${formatDate(task.doneAt)}`,
	].filter((detail) => typeof detail === "string")

	if (editing && !done) {
		return (
			<li className="border-b py-3 last:border-b-0">
				<EditTask
					task={task}
					designTasks={props.designTasks}
					shown={props.shown}
					onClose={() => setEditing(false)}
				/>
			</li>
		)
	}

	return (
		<li className="border-b last:border-b-0">
			<div className="flex items-start gap-1">
				{/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI renders the checkbox input inside this label. */}
				<label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-start gap-3 py-2.5 pr-1">
					<Checkbox checked={done} onCheckedChange={() => props.onToggle(task)} />
					<span className="flex min-w-0 flex-col text-sm">
						<span
							className={cn(
								"pt-0.5 whitespace-pre-wrap wrap-anywhere",
								done && "text-muted-foreground line-through",
							)}
						>
							{task.text}
						</span>
						{details.length > 0 && (
							<span className="text-xs text-muted-foreground wrap-anywhere">
								{details.join(", ")}
							</span>
						)}
						{!done && <NeededBefore task={task} />}
					</span>
				</label>
				{done ? (
					<Button variant="ghost" className="px-3" onClick={() => props.onToggle(task)}>
						{props.archived ? "Reopen" : "Undo"}
					</Button>
				) : (
					<Button
						variant="ghost"
						className="w-11 px-0 text-muted-foreground"
						aria-label={`Edit ${task.text}`}
						onClick={() => setEditing(true)}
					>
						<Pencil aria-hidden />
					</Button>
				)}
			</div>
			{props.failed && (
				<p role="alert" className="pb-2 pl-9 text-sm font-medium text-late">
					{failedTickWording(props.failed)}
				</p>
			)}
		</li>
	)
}
