import { createFileRoute } from "@tanstack/react-router"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { TaskBoard } from "@/features/tasks/components/task-board"

export const Route = createFileRoute("/_layout/tasks")({
	component: TasksPage,
})

function TasksPage() {
	return (
		<PanelBoundary>
			<TaskBoard />
		</PanelBoundary>
	)
}
