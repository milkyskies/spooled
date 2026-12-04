import { DragDropProvider } from "@dnd-kit/react"
import { isSortable } from "@dnd-kit/react/sortable"
import { formatDay, todayIso } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useReorderQueue } from "@/services/api/queue/use-reorder-queue"
import { prioritiesAfterMove, type QueueDay } from "../queue-days"
import { QueueCard } from "./queue-card"

interface QueueDayGroupProps {
	day: QueueDay
	firstNumber: number
}

const dayHeading = (dueOn: string | undefined, today: string) => {
	if (!dueOn) return "No due date"
	if (dueOn < today) return `${formatDay(dueOn)} · overdue`
	if (dueOn === today) return `${formatDay(dueOn)} · today`

	return formatDay(dueOn)
}

export function QueueDayGroup(props: QueueDayGroupProps) {
	const reorder = useReorderQueue({ optimistic: true })
	const group = props.day.dueOn ?? "no-date"
	const today = todayIso()
	const overdue = props.day.dueOn !== undefined && props.day.dueOn < today

	return (
		<section className="flex min-w-0 flex-col gap-2">
			<h3 className={cn("text-sm font-medium", overdue && "text-late")}>
				{dayHeading(props.day.dueOn, today)}
			</h3>
			<DragDropProvider
				onDragEnd={(event) => {
					if (event.canceled) return

					const source = event.operation.source

					if (!isSortable(source)) return

					const changes = prioritiesAfterMove(props.day.entries, source.initialIndex, source.index)

					if (changes.length > 0) reorder.mutate({ changes })
				}}
			>
				<ol className="grid items-start gap-3 sm:grid-cols-[repeat(auto-fill,minmax(15rem,1fr))]">
					{props.day.entries.map((entry, index) => (
						<QueueCard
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
