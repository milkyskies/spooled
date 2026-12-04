import { useSuspenseQueries } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LostTicks } from "@/features/shared/components/lost-ticks"
import { Panel } from "@/features/shared/components/panel"
import { TaskRow } from "@/features/shared/components/task-row"
import { splitTasks } from "@/features/shared/task-list"
import { useTaskTicks } from "@/features/shared/use-task-ticks"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"
import { getTasksQueryOptions } from "@/services/api/task/get-tasks-query-options"

// The owner's open tasks, so the Now page holds every thing waiting on him.
export function OpenTasks() {
	// Editing a task needs the designs, so they load with the list and the panel stays on screen when the form opens.
	useSuspenseQueries({ queries: [getTasksQueryOptions(), getDesignsQueryOptions()] })
	const ticks = useTaskTicks()
	const { listed } = splitTasks(ticks.tasks, "owner", ticks.touched)
	const open = listed.filter((task) => task.doneAt === undefined).length

	return (
		<Panel title="Your tasks" aside={open > 0 ? `${open} open` : undefined} as="h3">
			<LostTicks ticks={ticks} />
			{listed.length === 0 ? (
				<p className="text-sm text-muted-foreground">No open tasks.</p>
			) : (
				<ul className="tile px-3 py-1">
					{listed.map((task) => (
						<TaskRow
							key={task.id}
							task={task}
							designTasks={ticks.tasks.filter((entry) => entry.designSlug === task.designSlug)}
							shown={listed}
							showWho={false}
							showDesign
							failed={ticks.failed.get(task.id)}
							onToggle={ticks.toggle}
						/>
					))}
				</ul>
			)}
			<Link
				to="/tasks"
				className="flex min-h-11 w-fit items-center text-sm font-medium hover:underline"
			>
				All tasks
			</Link>
		</Panel>
	)
}
