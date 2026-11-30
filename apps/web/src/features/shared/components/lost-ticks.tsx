import { X } from "lucide-react"
import { Button } from "@/features/shared/ui/button"
import type { TaskTicks } from "@/features/shared/use-task-ticks"

interface LostTicksProps {
	ticks: TaskTicks
}

// A row shows its own failure, except when the task was deleted elsewhere and the refetch takes the row away.
export function LostTicks(props: LostTicksProps) {
	const lost = [...props.ticks.failed].filter(
		([id]) => !props.ticks.tasks.some((task) => task.id === id),
	)

	if (lost.length === 0) return null

	return (
		<div
			role="alert"
			className="sticky top-2 z-10 flex flex-col gap-1 rounded-md border border-late bg-background pl-3 text-sm font-medium text-late"
		>
			{lost.map(([id, failed]) => (
				<div key={id} className="flex items-start justify-between gap-2">
					<p className="my-3 line-clamp-4 wrap-anywhere">
						Not saved, because the task is no longer on the list: {failed.text}
					</p>
					<Button
						variant="ghost"
						className="w-11 px-0"
						aria-label="Close this message"
						onClick={() => props.ticks.dismiss(id)}
					>
						<X aria-hidden />
					</Button>
				</div>
			))}
		</div>
	)
}
