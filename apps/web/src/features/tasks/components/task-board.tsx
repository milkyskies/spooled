import { useSuspenseQueries } from "@tanstack/react-query"
import { useState } from "react"
import { NewTaskForm } from "@/features/shared/components/add-task"
import { DataTable } from "@/features/shared/components/data-table"
import { DetailPanel } from "@/features/shared/components/detail-panel"
import { LostTicks } from "@/features/shared/components/lost-ticks"
import type { TableSort } from "@/features/shared/table-sort"
import { countOpen, splitTasks, type TaskView } from "@/features/shared/task-list"
import { useListBesideDetail } from "@/features/shared/use-media-query"
import { type TaskTicks, useTaskTicks } from "@/features/shared/use-task-ticks"
import { NothingOpen } from "@/features/tasks/components/nothing-open"
import { TaskCards } from "@/features/tasks/components/task-cards"
import { taskColumns } from "@/features/tasks/components/task-columns"
import { TaskFilters } from "@/features/tasks/components/task-filters"
import { TaskPanel } from "@/features/tasks/components/task-panel"
import { designOptions, filterTasks, type TaskShow } from "@/features/tasks/task-filter"
import { cn } from "@/lib/utils"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"
import { getTasksQueryOptions } from "@/services/api/task/get-tasks-query-options"

interface TaskBoardProps {
	selectedId: string | undefined
	// Choosing a row, which replaces the address so the arrow keys leave no trail of history.
	onSelect: (id: string) => void
	onClose: () => void
}

// A table with the chosen task beside it from 1024 px. A phone keeps the cards by design, where each task is ticked and edited in place.
export function TaskBoard(props: TaskBoardProps) {
	// The task form needs the designs. Loading them here keeps the board on screen when a form opens.
	useSuspenseQueries({ queries: [getTasksQueryOptions(), getDesignsQueryOptions()] })
	const ticks = useTaskTicks()
	const besideDetail = useListBesideDetail()

	if (!besideDetail) return <TaskCards ticks={ticks} />

	return <TaskDesk {...props} ticks={ticks} />
}

const emptyText: Record<TaskShow, string> = {
	open: "No open task passes these filters.",
	waiting: "No task waits for anything.",
	done: "No task is done yet.",
}

interface TaskDeskProps extends TaskBoardProps {
	ticks: TaskTicks
}

function TaskDesk(props: TaskDeskProps) {
	const { ticks } = props
	const [view, setView] = useState<TaskView>("owner")
	const [show, setShow] = useState<TaskShow>("open")
	const [design, setDesign] = useState<string | undefined>(undefined)
	const [sort, setSort] = useState<TableSort | undefined>(undefined)
	const [adding, setAdding] = useState(false)
	const [editingId, setEditingId] = useState<string | undefined>(undefined)

	const rows = filterTasks(ticks.tasks, { view, show, design }, ticks.touched)
	const { listed } = splitTasks(ticks.tasks, view, ticks.touched)
	const { waiting, done } = splitTasks(ticks.tasks, view, new Set())
	const open = countOpen(ticks.tasks, view)
	const selected = ticks.tasks.find((task) => task.id === props.selectedId)
	const besideTable = adding || selected !== undefined

	const select = (id: string) => {
		setAdding(false)
		props.onSelect(id)
	}

	const edit = (id: string) => {
		select(id)
		setEditingId(id)
	}

	const startAdding = () => {
		setAdding(true)
		setEditingId(undefined)
	}

	const showAll = () => {
		setView("all")
		setDesign(undefined)
	}

	const nothingOpen = show === "open" && design === undefined && rows.length === 0

	return (
		<div
			className={cn(
				"grid items-start gap-6",
				besideTable && "grid-cols-[minmax(0,1fr)_clamp(20rem,34%,30rem)]",
			)}
		>
			<div className="flex min-w-0 flex-col gap-3">
				<header className="flex flex-col gap-3">
					<div className="flex items-baseline justify-between gap-3 border-b pb-1">
						<h1 className="type-heading">Tasks</h1>
						<p className="text-xs text-muted-foreground">
							{rows.length} {rows.length === 1 ? "task" : "tasks"} shown
						</p>
					</div>
					<TaskFilters
						view={view}
						show={show}
						design={design}
						designs={designOptions(
							ticks.tasks.filter((task) => view === "all" || task.who === view),
						)}
						open={open}
						waiting={waiting.length}
						done={done.length}
						adding={adding}
						onViewChange={setView}
						onShowChange={setShow}
						onDesignChange={setDesign}
						onAdd={startAdding}
					/>
				</header>
				<LostTicks ticks={ticks} />
				{nothingOpen ? (
					<NothingOpen view={view} elsewhere={countOpen(ticks.tasks, "all")} onShowAll={showAll} />
				) : (
					<>
						<DataTable
							label="Tasks"
							columns={taskColumns({ show, failed: ticks.failed, onToggle: ticks.toggle })}
							rows={rows}
							rowId={(task) => task.id}
							selectedId={adding ? undefined : props.selectedId}
							sort={sort}
							empty={emptyText[show]}
							onSelect={select}
							onOpen={edit}
							onSortChange={setSort}
						/>
						<p className="text-xs text-muted-foreground">
							{show === "done"
								? "Up and down choose a task."
								: "Up and down choose a task, Enter edits it."}
						</p>
					</>
				)}
			</div>
			{adding && (
				<DetailPanel
					label="New task"
					title={<h2 className="type-title">New task</h2>}
					onClose={() => setAdding(false)}
				>
					<div className="p-3">
						<NewTaskForm
							who={view === "agent" ? "agent" : "owner"}
							onClose={() => setAdding(false)}
						/>
					</div>
				</DetailPanel>
			)}
			{!adding && selected && (
				<TaskPanel
					key={selected.id}
					task={selected}
					designTasks={ticks.tasks.filter((task) => task.designSlug === selected.designSlug)}
					shown={listed.filter((task) => task.designSlug === selected.designSlug)}
					editing={editingId === selected.id}
					failed={ticks.failed.get(selected.id)}
					onToggle={ticks.toggle}
					onEdit={(editing) => setEditingId(editing ? selected.id : undefined)}
					onClose={() => {
						setEditingId(undefined)
						props.onClose()
					}}
				/>
			)}
		</div>
	)
}
