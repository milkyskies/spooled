import { Link } from "@tanstack/react-router"
import type { TableColumn } from "@/features/shared/components/data-table"
import { NeededBefore } from "@/features/shared/components/needed-before"
import { failedTickWording } from "@/features/shared/components/task-row"
import { Checkbox } from "@/features/shared/ui/checkbox"
import type { FailedTick } from "@/features/shared/use-task-ticks"
import type { TaskShow } from "@/features/tasks/task-filter"
import { formatDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Task, TaskWho } from "@/models/task"

export const whoWord = (who: TaskWho) => (who === "agent" ? "Agent" : "Me")

interface TaskColumnsOptions {
	show: TaskShow
	failed: ReadonlyMap<string, FailedTick>
	onToggle: (task: Task) => void
}

export const taskColumns = (options: TaskColumnsOptions): ReadonlyArray<TableColumn<Task>> => [
	{
		key: "done",
		header: "",
		className: "w-11",
		cell: (task) => (
			<Checkbox
				aria-label={`Done: ${task.text}`}
				checked={task.doneAt !== undefined}
				onCheckedChange={() => options.onToggle(task)}
			/>
		),
	},
	{
		key: "task",
		header: "Task",
		sortValue: (task) => task.text,
		cell: (task) => {
			const failed = options.failed.get(task.id)
			const done = task.doneAt !== undefined

			return (
				<span className="flex min-w-0 flex-col gap-0.5 pt-0.5">
					<span
						className={cn(
							"line-clamp-2 wrap-anywhere",
							options.show === "open" && done && "text-muted-foreground line-through",
						)}
					>
						{task.text}
					</span>
					<span className="truncate text-xs text-muted-foreground @2xl/table:hidden">
						{task.designName ?? "No design"}, {whoWord(task.who)}
					</span>
					{!done && <NeededBefore task={task} />}
					{failed && (
						<span role="alert" className="text-xs font-medium text-late">
							{failedTickWording(failed)}
						</span>
					)}
				</span>
			)
		},
	},
	{
		key: "design",
		header: "Design",
		className: "hidden w-52 @2xl/table:table-cell",
		sortValue: (task) => task.designName,
		cell: (task) =>
			task.designSlug ? (
				<Link
					to="/designs/$slug"
					params={{ slug: task.designSlug }}
					className="block truncate pt-0.5 hover:underline"
				>
					{task.designName}
				</Link>
			) : (
				<span className="block pt-0.5 text-muted-foreground">No design</span>
			),
	},
	{
		key: "who",
		header: "Who",
		className: "hidden w-20 @2xl/table:table-cell",
		sortValue: (task) => whoWord(task.who),
		cell: (task) => <span className="block pt-0.5">{whoWord(task.who)}</span>,
	},
	{
		key: "when",
		header: options.show === "done" ? "Done" : "Added",
		className: "w-20",
		firstDirection: "desc",
		sortValue: (task) => (options.show === "done" ? task.doneAt : task.createdAt),
		cell: (task) => {
			const when = options.show === "done" ? task.doneAt : task.createdAt

			return <span className="block pt-0.5 whitespace-nowrap">{when && formatDate(when)}</span>
		},
	},
]
