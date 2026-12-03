import { useSuspenseQuery } from "@tanstack/react-query"
import { format } from "date-fns"
import {
	dayWindow,
	hourTicks,
	layoutBlocks,
	layoutPins,
	percentOf,
} from "@/features/day/day-layout"
import { useNow } from "@/features/day/use-now"
import { Panel } from "@/features/shared/components/panel"
import { formatClock, formatDay, formatMinutes } from "@/lib/format"
import { cn } from "@/lib/utils"
import { getQueueQueryOptions } from "@/services/api/queue/get-queue-query-options"

const pinLabelPlacement = (leftPercent: number) => {
	if (leftPercent < 8) return "left-0"
	if (leftPercent > 92) return "right-0"

	return "-translate-x-1/2"
}

export function DayStrip() {
	const { data: entries } = useSuspenseQuery(getQueueQueryOptions())
	const now = useNow(60_000)

	const span = dayWindow(now, entries)
	const blocks = layoutBlocks(entries, span, now)
	const pins = layoutPins(entries, span)
	const ticks = hourTicks(span, 3)
	const nowPercent = percentOf(span, now)
	const lateCount = blocks.filter((block) => block.entry.late).length
	const fromLastReport = entries.some((entry) => entry.fromLastReport)

	return (
		<Panel
			title="Next 48 hours"
			aside={`${blocks.length} in the window${lateCount > 0 ? `, ${lateCount} late` : ""}`}
		>
			<div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
				<div className="relative min-w-[64rem] pt-6 pb-8">
					{ticks.map((tick) => {
						const left = percentOf(span, tick)
						const midnight = tick.getHours() === 0

						return (
							<div
								key={tick.toISOString()}
								className={cn(
									"absolute top-0 bottom-0 border-l",
									midnight ? "border-input" : "border-border",
								)}
								style={{ left: `${left}%` }}
							>
								<span
									className={cn(
										"absolute top-0 left-1 whitespace-nowrap text-xs",
										midnight ? "text-sm font-medium" : "text-muted-foreground",
									)}
								>
									{midnight ? format(tick, "EEE d MMM") : format(tick, "HH:mm")}
								</span>
							</div>
						)
					})}

					<div className="relative h-24 rounded-md bg-muted">
						{blocks.map((block) => (
							<div
								key={block.entry.id}
								className={cn(
									"@container absolute top-2 bottom-2 flex min-w-0 flex-col justify-center overflow-hidden border-l-2 px-2",
									block.entry.late
										? "border-background bg-late text-background"
										: "border-input bg-background",
								)}
								style={{ left: `${block.leftPercent}%`, width: `${block.widthPercent}%` }}
								title={`${block.number}. ${block.entry.title}, finish ${formatClock(block.entry.estimatedFinishAt, now)}`}
							>
								{block.donePercent > 0 ? (
									<div
										className="absolute inset-y-0 left-0 bg-input"
										style={{ width: `${block.donePercent}%` }}
									/>
								) : null}
								<span className="relative type-title">{block.number}</span>
								<span className="relative truncate text-xs @max-[6rem]:hidden">
									{block.entry.title}
								</span>
							</div>
						))}
					</div>

					{pins.map((pin) => (
						<div
							key={pin.dueOn}
							className={cn(
								"absolute top-6 bottom-0 w-0",
								pin.late ? "text-late" : "text-foreground",
							)}
							style={{ left: `${pin.leftPercent}%` }}
						>
							<div className="absolute top-0 bottom-6 border-l-2 border-current" />
							<span
								className={cn(
									"absolute bottom-0 whitespace-nowrap text-xs font-medium",
									pinLabelPlacement(pin.leftPercent),
								)}
							>
								{pin.overdue ? "overdue" : "due"} {formatDay(pin.dueOn)}
							</span>
						</div>
					))}

					<div className="absolute top-4 bottom-6 w-0 text-live" style={{ left: `${nowPercent}%` }}>
						<div className="absolute top-2 bottom-0 border-l-2 border-current" />
						<span className="absolute top-0 left-1.5 text-sm font-medium">Now</span>
					</div>
				</div>
			</div>

			{fromLastReport ? (
				<p className="text-sm text-muted-foreground">
					The printer is paused or not reporting, so these times are estimates from its last report.
				</p>
			) : null}

			{blocks.length === 0 ? (
				<p className="text-sm text-muted-foreground">Nothing queued in the next 48 hours.</p>
			) : (
				<ol className="flex flex-col divide-y">
					{blocks.map((block) => (
						<li key={block.entry.id} className="flex items-baseline gap-3 py-2 text-sm">
							<span className="w-6 shrink-0 type-heading">{block.number}</span>
							<span className="min-w-0 flex-1 truncate font-medium">{block.entry.title}</span>
							<span className="hidden shrink-0 text-muted-foreground sm:inline">
								{block.entry.minutes === undefined
									? "time unknown"
									: formatMinutes(block.entry.minutes)}
							</span>
							<span
								className={cn(
									"shrink-0 text-right whitespace-nowrap",
									block.entry.late && "font-medium text-late",
								)}
							>
								{formatClock(block.startsAt, now)} –{" "}
								{formatClock(block.entry.estimatedFinishAt, now)}
							</span>
						</li>
					))}
				</ol>
			)}
		</Panel>
	)
}
