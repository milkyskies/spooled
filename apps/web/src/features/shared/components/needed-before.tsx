import { useSuspenseQuery } from "@tanstack/react-query"
import { neededBeforeText } from "@/features/shared/needed-before"
import type { Task } from "@/models/task"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"

interface NeededBeforeProps {
	task: Task
}

export function NeededBefore(props: NeededBeforeProps) {
	const { data: designs } = useSuspenseQuery(getDesignsQueryOptions())

	return props.task.neededBeforePlates.map((plate) => (
		<span key={plate.id} className="text-xs text-muted-foreground wrap-anywhere">
			{neededBeforeText(plate, props.task.designSlug, designs)}
		</span>
	))
}
