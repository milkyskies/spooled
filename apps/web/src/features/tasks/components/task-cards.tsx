import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { AddTask } from "@/features/shared/components/add-task"
import { DoneTasks } from "@/features/shared/components/done-tasks"
import { LostTicks } from "@/features/shared/components/lost-ticks"
import { Panel } from "@/features/shared/components/panel"
import { TaskRow } from "@/features/shared/components/task-row"
import { WaitingTasks } from "@/features/shared/components/waiting-tasks"
import { WhoPicker } from "@/features/shared/components/who-picker"
import { countOpen, groupByDesign, splitTasks, type TaskView } from "@/features/shared/task-list"
import type { TaskTicks } from "@/features/shared/use-task-ticks"
import { NothingOpen } from "@/features/tasks/components/nothing-open"
import { TaskCard } from "@/features/tasks/components/task-card"
import { views } from "@/features/tasks/components/task-filters"

interface TaskCardsProps {
	ticks: TaskTicks
}

// The phone's task list: one card per design, each task edited where it stands, and the finished ones folded away below.
export function TaskCards(props: TaskCardsProps) {
	const [view, setView] = useState<TaskView>("owner")
	const ticks = props.ticks

	const { listed, waiting, done } = splitTasks(ticks.tasks, view, ticks.touched)
	const groups = groupByDesign(listed)
	const open = countOpen(ticks.tasks, view)

	return (
		<Panel title="Tasks" aside={open > 0 && `${open} open`} className="min-w-0">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<WhoPicker legend="Whose tasks" options={views} value={view} onChange={setView} />
				<AddTask who={view === "agent" ? "agent" : "owner"} formClassName="max-w-xl tile p-3" />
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
						<TaskCard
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
						</TaskCard>
					))}
				</div>
			)}
			<WaitingTasks
				tasks={waiting}
				showDesign
				showWho={view === "all"}
				className="max-w-3xl tile px-3 py-1"
			/>
			<DoneTasks count={done.length}>
				<ul className="max-w-3xl tile px-3 py-1">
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
