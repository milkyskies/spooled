import { useSuspenseQuery } from "@tanstack/react-query"
import { Panel } from "@/features/shared/components/panel"
import { formatClock, formatDay } from "@/lib/format"
import { getQueueQueryOptions } from "@/services/api/queue/get-queue-query-options"

export function LateEntries() {
	const { data: entries } = useSuspenseQuery(getQueueQueryOptions())
	const late = entries.filter((entry) => entry.late)

	return (
		<Panel title="Late" aside={late.length > 0 ? `${late.length} behind` : undefined}>
			{late.length === 0 ? (
				<p className="text-sm text-muted-foreground">Everything finishes on its due day.</p>
			) : (
				<ul className="flex flex-col divide-y divide-border">
					{late.map((entry) => (
						<li key={entry.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
							<span className="truncate font-medium">{entry.title}</span>
							<span className="shrink-0 text-late">
								due {entry.dueOn ? formatDay(entry.dueOn) : "—"}, finish{" "}
								{formatClock(entry.estimatedFinishAt)}
							</span>
						</li>
					))}
				</ul>
			)}
		</Panel>
	)
}
