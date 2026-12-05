import { AddTask } from "@/features/shared/components/add-task"
import { DoneTasks } from "@/features/shared/components/done-tasks"
import { LostTicks } from "@/features/shared/components/lost-ticks"
import { TaskRow } from "@/features/shared/components/task-row"
import { WaitingTasks } from "@/features/shared/components/waiting-tasks"
import { countOpen, splitTasks } from "@/features/shared/task-list"
import { useTaskTicks } from "@/features/shared/use-task-ticks"
import type { Design } from "@/models/design"

interface DesignTasksProps {
	design: Design
}

export function DesignTasks(props: DesignTasksProps) {
	const ticks = useTaskTicks()

	const designTasks = ticks.tasks.filter((task) => task.designSlug === props.design.slug)
	const { listed, waiting, done } = splitTasks(designTasks, "all", ticks.touched)
	const open = countOpen(designTasks, "all")

	const emptyText = (() => {
		if (waiting.length > 0) return "Every open task waits for something"
		if (done.length === 0) return "No tasks yet"

		return "Every task is done"
	})()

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
				{open > 0 && <p className="text-xs text-muted-foreground">{open} open</p>}
			</div>
			<LostTicks ticks={ticks} />
			{listed.length === 0 ? (
				<p className="rounded-md bg-muted px-3 py-4 text-center text-sm text-muted-foreground">
					{emptyText}
				</p>
			) : (
				<ul className="border-y">{listed.map(row(false))}</ul>
			)}
			<AddTask designSlug={props.design.slug} who="owner" />
			<WaitingTasks tasks={waiting} showWho />
			<DoneTasks count={done.length}>
				<ul>{done.map(row(true))}</ul>
			</DoneTasks>
		</section>
	)
}
