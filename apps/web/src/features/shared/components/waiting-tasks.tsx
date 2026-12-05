import { DoneTasks } from "@/features/shared/components/done-tasks"
import { ReadyNow } from "@/features/shared/components/ready-now"
import type { Task } from "@/models/task"

interface WaitingTasksProps {
	tasks: ReadonlyArray<Task>
	showDesign?: boolean
	showWho?: boolean
	className?: string
}

export function WaitingTasks(props: WaitingTasksProps) {
	return (
		<DoneTasks count={props.tasks.length} label={`Waiting (${props.tasks.length})`}>
			<ul className={props.className}>
				{props.tasks.map((task) => {
					const details = [
						props.showWho && task.who === "agent" && "Agent",
						props.showDesign && (task.designName ?? "No design"),
					].filter((detail) => typeof detail === "string")

					return (
						<li
							key={task.id}
							className="flex items-start justify-between gap-3 border-b py-2.5 last:border-b-0"
						>
							<span className="flex min-w-0 flex-col gap-0.5 text-sm">
								<span className="whitespace-pre-wrap wrap-anywhere">{task.text}</span>
								<span className="text-xs text-muted-foreground wrap-anywhere">
									Waiting for {task.waitingFor}
									{details.length > 0 && `. ${details.join(", ")}`}
								</span>
							</span>
							<ReadyNow task={task} className="shrink-0" />
						</li>
					)
				})}
			</ul>
		</DoneTasks>
	)
}
