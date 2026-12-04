import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { Panel } from "@/features/shared/components/panel"
import { formatClock, formatMinutes } from "@/lib/format"
import { getPrinterStatusQueryOptions } from "@/services/api/printer/get-printer-status-query-options"
import { getQueueQueryOptions } from "@/services/api/queue/get-queue-query-options"
import { groupByStartDay, queueClearsAt } from "../queue-days"
import { QueueDayGroup } from "./queue-day-group"

export function QueueBoard() {
	const { data: entries } = useSuspenseQuery(getQueueQueryOptions())
	const { data: printer } = useQuery(getPrinterStatusQueryOptions())
	const startable = entries.some((entry) => entry.status === "queued" && entry.plateName)
	const days = groupByStartDay(entries)
	const totalMinutes = entries.reduce((sum, entry) => sum + (entry.minutes ?? 0), 0)
	const clearsAt = queueClearsAt(entries)
	const estimate = entries.some((entry) => entry.fromLastReport) ? " (estimate)" : ""

	const firstNumbers = days.map((_, index) =>
		days.slice(0, index).reduce((count, day) => count + day.entries.length, 1),
	)
	const waitingBefore = days.map(
		(_, index) =>
			days
				.slice(0, index)
				.flatMap((day) => day.entries)
				.filter((entry) => entry.status !== "printing").length,
	)

	return (
		<Panel
			title="Queue"
			as="h3"
			aside={
				clearsAt
					? `${entries.length} plates · ${formatMinutes(totalMinutes)} · clear ${formatClock(clearsAt)}${estimate}`
					: undefined
			}
		>
			{printer?.startBlockedBy && startable && (
				<p role="status" className="text-sm text-muted-foreground">
					Start waits: {printer.startBlockedBy}.
				</p>
			)}
			{days.length === 0 ? (
				<p className="text-sm text-muted-foreground">The rail is empty.</p>
			) : (
				<div className="flex flex-col gap-6">
					{days.map((day, index) => (
						<QueueDayGroup
							key={day.startsOn}
							day={day}
							firstNumber={firstNumbers[index] ?? 1}
							waitingBefore={waitingBefore[index] ?? 0}
						/>
					))}
				</div>
			)}
		</Panel>
	)
}
