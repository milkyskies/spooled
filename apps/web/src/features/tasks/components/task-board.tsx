import { useSuspenseQueries } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { AddTask } from "@/features/shared/components/add-task"
import { DoneTasks } from "@/features/shared/components/done-tasks"
import { LostTicks } from "@/features/shared/components/lost-ticks"
import { Panel } from "@/features/shared/components/panel"
import { TaskRow } from "@/features/shared/components/task-row"
import { WhoPicker } from "@/features/shared/components/who-picker"
import { countOpen, groupByDesign, splitTasks, type TaskView } from "@/features/shared/task-list"
import { useTaskTicks } from "@/features/shared/use-task-ticks"
import { NothingOpen } from "@/features/tasks/components/nothing-open"
import { TaskTicket } from "@/features/tasks/components/task-ticket"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"
import { getTasksQueryOptions } from "@/services/api/task/get-tasks-query-options"

const views = [
	{ value: "owner", label: "Mine" },
	{ value: "agent", label: "Agents’" },
	{ value: "all", label: "All" },
] as const

export function TaskBoard() {
	const [view, setView] = useState<TaskView>("owner")
	// The task form needs the designs. Loading them here keeps the board on screen when a form opens.
	useSuspenseQueries({ queries: [getTasksQueryOptions(), getDesignsQueryOptions()] })
	const ticks = useTaskTicks()

	const { listed, done } = splitTasks(ticks.tasks, view, ticks.touched)
	const groups = groupByDesign(listed)
	const open = countOpen(ticks.tasks, view)

	return (
		<Panel title="Tasks" aside={open > 0 && `${open} open`} className="min-w-0">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<WhoPicker legend="Whose tasks" options={views} value={view} onChange={setView} />
				<AddTask
					who={view === "agent" ? "agent" : "owner"}
					formClassName="max-w-xl bg-ticket p-3 text-ticket-foreground shadow-[0_1px_0_rgb(0_0_0/0.15),0_6px_14px_-8px_rgb(0_0_0/0.45)]"
				/>
			</div>
			<LostTicks ticks={ticks} />
			{groups.length === 0 ? (
				<NothingOpen
					view={view}
					elsewhere={countOpen(ticks.tasks, "all")}
					onShowAll={() => setView("all")}
				/>
			) : (
				<div className="gap-6 lg:columns-2 2xl:columns-3">
					{groups.map((group) => (
						<TaskTicket
							key={group.designSlug ?? ""}
							aside={`${countOpen(group.tasks, "all")} open`}
							title={
								group.designSlug ? (
									<Link
										to="/designs/$slug"
										params={{ slug: group.designSlug }}
										className="flex min-h-11 items-center hover:underline"
									>
										{group.designName}
									</Link>
								) : (
									"No design"
								)
							}
						>
							<ul>
								{group.tasks.map((task) => (
									<TaskRow
										key={task.id}
										task={task}
										designTasks={ticks.tasks.filter(
											(entry) => entry.designSlug === group.designSlug,
										)}
										shown={group.tasks}
										showWho={view === "all"}
										failed={ticks.failed.get(task.id)}
										onToggle={ticks.toggle}
									/>
								))}
							</ul>
						</TaskTicket>
					))}
				</div>
			)}
			<DoneTasks count={done.length}>
				<ul className="max-w-3xl bg-ticket px-3 py-1 text-ticket-foreground">
					{done.map((task) => (
						<TaskRow
							key={task.id}
							task={task}
							designTasks={[]}
							shown={[]}
							archived
							showDesign
							showWho={view === "all"}
							failed={ticks.failed.get(task.id)}
							onToggle={ticks.toggle}
						/>
					))}
				</ul>
			</DoneTasks>
		</Panel>
	)
}
