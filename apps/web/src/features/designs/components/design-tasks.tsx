import { AddTask } from "@/features/shared/components/add-task"
import { DoneTasks } from "@/features/shared/components/done-tasks"
import { LostTicks } from "@/features/shared/components/lost-ticks"
import { TaskRow } from "@/features/shared/components/task-row"
import { countOpen, splitTasks } from "@/features/shared/task-list"
import { useTaskTicks } from "@/features/shared/use-task-ticks"
import type { Design } from "@/models/design"

interface DesignTasksProps {
	design: Design
}

export function DesignTasks(props: DesignTasksProps) {
	const ticks = useTaskTicks()

	const designTasks = ticks.tasks.filter((task) => task.designSlug === props.design.slug)
	const { listed, done } = splitTasks(designTasks, "all", ticks.touched)
	const open = countOpen(designTasks, "all")

	const row = (archived: boolean) => (task: (typeof designTasks)[number]) => (
		<TaskRow
			key={task.id}
			task={task}
			designTasks={designTasks}
			shown={listed}
			archived={archived}
			showWho
			failed={ticks.failed.get(task.id)}
			onToggle={ticks.toggle}
		/>
	)

	return (
		<section className="flex min-w-0 flex-col gap-2">
			<div className="flex items-baseline justify-between gap-3">
				<h2 className="text-sm font-medium">Tasks</h2>
				{open > 0 && <p className="text-xs text-ticket-foreground/70">{open} open</p>}
			</div>
			<LostTicks ticks={ticks} />
			{listed.length === 0 ? (
				<p className="border-2 border-dashed border-ticket-foreground/25 px-3 py-4 text-center text-sm text-ticket-foreground/70">
					{done.length === 0 ? "No tasks yet" : "Every task is done"}
				</p>
			) : (
				<ul className="border-y border-dashed border-ticket-foreground/25">
					{listed.map(row(false))}
				</ul>
			)}
			<AddTask designSlug={props.design.slug} who="owner" />
			<DoneTasks count={done.length}>
				<ul>{done.map(row(true))}</ul>
			</DoneTasks>
		</section>
	)
}
