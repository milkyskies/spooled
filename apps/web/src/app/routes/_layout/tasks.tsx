import { createFileRoute } from "@tanstack/react-router"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { TaskBoard } from "@/features/tasks/components/task-board"

interface TasksSearch {
	readonly task?: string
}

export const Route = createFileRoute("/_layout/tasks")({
	validateSearch: (search: Record<string, unknown>): TasksSearch =>
		typeof search.task === "string" && search.task !== "" ? { task: search.task } : {},
	component: TasksPage,
})

function TasksPage() {
	const search = Route.useSearch()
	const navigate = Route.useNavigate()

	return (
		<PanelBoundary>
			<TaskBoard
				selectedId={search.task}
				onSelect={(task) => void navigate({ search: { task }, replace: true, resetScroll: false })}
				onClose={() => void navigate({ search: {}, replace: true, resetScroll: false })}
			/>
		</PanelBoundary>
	)
}
