import { DragDropProvider } from "@dnd-kit/react"
import { isSortable } from "@dnd-kit/react/sortable"
import { formatDay, todayIso } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useReorderQueue } from "@/services/api/queue/use-reorder-queue"
import { prioritiesAfterMove, type QueueDay } from "../queue-days"
import { QueueTicket } from "./queue-ticket"

interface QueueDayRailProps {
	day: QueueDay
	firstNumber: number
}

const dayHeading = (dueOn: string | undefined, today: string) => {
	if (!dueOn) return "No due date"
	if (dueOn < today) return `${formatDay(dueOn)} · overdue`
	if (dueOn === today) return `${formatDay(dueOn)} · today`

	return formatDay(dueOn)
}

export function QueueDayRail(props: QueueDayRailProps) {
	const reorder = useReorderQueue({ optimistic: true })
	const group = props.day.dueOn ?? "no-date"
	const today = todayIso()
	const overdue = props.day.dueOn !== undefined && props.day.dueOn < today

	return (
		<section className="flex min-w-0 flex-col gap-2">
			<h3
				className={cn(
					"font-heading text-lg font-semibold uppercase tracking-wide",
					overdue && "text-late",
				)}
			>
				{dayHeading(props.day.dueOn, today)}
			</h3>
			<div
				className="h-2 rounded-full bg-rail shadow-[inset_0_-2px_0_rgb(0_0_0/0.25)]"
				aria-hidden
			/>
			<DragDropProvider
				onDragEnd={(event) => {
					if (event.canceled) return

					const source = event.operation.source

					if (!isSortable(source)) return

					const changes = prioritiesAfterMove(props.day.entries, source.initialIndex, source.index)

					if (changes.length > 0) reorder.mutate({ changes })
				}}
			>
				<ol className="-mt-1 flex flex-wrap items-start gap-3">
					{props.day.entries.map((entry, index) => (
						<QueueTicket
							key={entry.id}
							entry={entry}
							number={props.firstNumber + index}
							index={index}
							group={group}
						/>
					))}
				</ol>
			</DragDropProvider>
		</section>
	)
}
