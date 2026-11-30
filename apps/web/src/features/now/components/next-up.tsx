import { useSuspenseQuery } from "@tanstack/react-query"
import { Panel } from "@/features/shared/components/panel"
import { PrintAnywayMark } from "@/features/shared/components/print-anyway-mark"
import { ReadinessMark } from "@/features/shared/components/readiness-mark"
import { formatClock, formatDay, formatMinutes } from "@/lib/format"
import { cn } from "@/lib/utils"
import { getQueueQueryOptions } from "@/services/api/queue/get-queue-query-options"

export function NextUp() {
	const { data: entries } = useSuspenseQuery(getQueueQueryOptions())
	const next = entries.find((entry) => entry.status === "queued")

	return (
		<Panel title="Next up">
			{next ? (
				<>
					<div className="flex items-baseline justify-between gap-3">
						<div className="min-w-0">
							<p className="truncate type-large">{next.title}</p>
							<p className="truncate text-sm text-muted-foreground">
								{[
									next.designSlug,
									next.purpose,
									next.minutes === undefined ? "time unknown" : formatMinutes(next.minutes),
								]
									.filter(Boolean)
									.join(" · ")}
							</p>
						</div>
						<div className={cn("shrink-0 text-right text-sm", next.late && "text-late")}>
							<p>{next.dueOn ? `due ${formatDay(next.dueOn)}` : "no due date"}</p>
							<p>finish {formatClock(next.estimatedFinishAt)}</p>
						</div>
					</div>
					{next.readiness && <ReadinessMark readiness={next.readiness} name={next.title} />}
					{next.printAnyway && <PrintAnywayMark />}
				</>
			) : (
				<p className="text-sm text-muted-foreground">Nothing queued.</p>
			)}
		</Panel>
	)
}
