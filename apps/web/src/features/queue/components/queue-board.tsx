import { useSuspenseQuery } from "@tanstack/react-query"
import { Panel } from "@/features/shared/components/panel"
import { formatClock, formatMinutes } from "@/lib/format"
import { getQueueQueryOptions } from "@/services/api/queue/get-queue-query-options"
import { groupByDueDay, queueClearsAt } from "../queue-days"
import { QueueDayGroup } from "./queue-day-group"

export function QueueBoard() {
	const { data: entries } = useSuspenseQuery(getQueueQueryOptions())
	const days = groupByDueDay(entries)
	const totalMinutes = entries.reduce((sum, entry) => sum + (entry.minutes ?? 0), 0)
	const clearsAt = queueClearsAt(entries)
	const estimate = entries.some((entry) => entry.fromLastReport) ? " (estimate)" : ""

	const firstNumbers = days.map((_, index) =>
		days.slice(0, index).reduce((count, day) => count + day.entries.length, 1),
	)

	return (
		<Panel
			title="Queue"
			aside={
				clearsAt
					? `${entries.length} plates · ${formatMinutes(totalMinutes)} · clear ${formatClock(clearsAt)}${estimate}`
					: undefined
			}
		>
			{days.length === 0 ? (
				<p className="text-sm text-muted-foreground">The rail is empty.</p>
			) : (
				<div className="flex flex-col gap-6 sm:flex-row sm:flex-wrap sm:gap-x-4">
					{days.map((day, index) => (
						<QueueDayGroup
							key={day.dueOn ?? "no-date"}
							day={day}
							firstNumber={firstNumbers[index] ?? 1}
						/>
					))}
				</div>
			)}
		</Panel>
	)
}
