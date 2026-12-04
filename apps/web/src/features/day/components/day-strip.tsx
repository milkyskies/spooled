import { useSuspenseQueries } from "@tanstack/react-query"
import { format } from "date-fns"
import { ChevronRight } from "lucide-react"
import {
	dayWindow,
	hourTicks,
	layoutBlocks,
	layoutPins,
	layoutPrinted,
	type PrintedRun,
	percentOf,
	recentlyPrinted,
} from "@/features/day/day-layout"
import { useNow } from "@/features/day/use-now"
import { Panel } from "@/features/shared/components/panel"
import { formatClock, formatDay, formatMinutes } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PrintJob } from "@/models/print-job"
import { getPrintJobsQueryOptions } from "@/services/api/print-job/get-print-jobs-query-options"
import { getQueueQueryOptions } from "@/services/api/queue/get-queue-query-options"

const pinLabelPlacement = (leftPercent: number) => {
	if (leftPercent < 8) return "left-0"
	if (leftPercent > 92) return "right-0"

	return "-translate-x-1/2"
}

const printedRuns = (jobs: ReadonlyArray<PrintJob>): ReadonlyArray<PrintedRun> =>
	jobs.flatMap((job) =>
		job.finishedAt === undefined
			? []
			: [
					{
						id: job.id,
						title: job.plate ?? job.designSlug ?? "Print",
						startedAt: job.startedAt,
						finishedAt: job.finishedAt,
						outcome: job.outcome,
					},
				],
	)

const outcomeWords: Record<PrintedRun["outcome"], string> = {
	success: "printed",
	failed: "failed",
	cancelled: "cancelled",
}

export function DayStrip() {
	const [queue, jobs] = useSuspenseQueries({
		queries: [getQueueQueryOptions(), getPrintJobsQueryOptions()],
	})
	const entries = queue.data
	const now = useNow(60_000)

	const printed = recentlyPrinted(printedRuns(jobs.data), now)
	const span = dayWindow(now, entries, printed)
	const blocks = layoutBlocks(entries, span, now)
	const printedBlocks = layoutPrinted(printed, span)
	const pins = layoutPins(entries, span)
	const ticks = hourTicks(span, 3)
	const nowPercent = percentOf(span, now)
	const lateCount = blocks.filter((block) => block.entry.late).length
	const fromLastReport = entries.some((entry) => entry.fromLastReport)

	return (
		<Panel
			title="Day strip"
			aside={`${printed.length} printed · ${blocks.length} to print${lateCount > 0 ? `, ${lateCount} late` : ""}`}
		>
			<div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
				<div className="relative min-w-[64rem] pt-12 pb-8">
					{ticks.map((tick) => {
						const left = percentOf(span, tick)
						const midnight = tick.getHours() === 0

						return (
							<div
								key={tick.toISOString()}
								className={cn(
									"absolute bottom-0 border-l",
									midnight ? "top-0 border-input" : "top-6 border-border",
								)}
								style={{ left: `${left}%` }}
							>
								{midnight && (
									<span className="absolute top-0 left-1 whitespace-nowrap text-sm font-medium">
										{format(tick, "EEE d MMM")}
									</span>
								)}
								<span
									className={cn(
										"absolute left-1 whitespace-nowrap text-xs text-muted-foreground",
										midnight ? "top-6" : "top-0",
									)}
								>
									{format(tick, "HH:mm")}
								</span>
							</div>
						)
					})}

					<div className="relative h-24 rounded-md bg-muted">
						{printedBlocks.map((block) => (
							<div
								key={block.run.id}
								className={cn(
									"@container absolute top-2 bottom-2 flex min-w-0 flex-col justify-center overflow-hidden border-l-2 border-background bg-input/40 px-2",
									block.run.outcome !== "success" && "text-late",
								)}
								style={{ left: `${block.leftPercent}%`, width: `${block.widthPercent}%` }}
								title={`${block.run.title}, ${outcomeWords[block.run.outcome]} ${formatClock(block.run.finishedAt, now)}`}
							>
								<span className="truncate text-xs font-medium @max-[4rem]:hidden">
									{block.run.title}
								</span>
								<span className="truncate text-xs @max-[6rem]:hidden">
									{outcomeWords[block.run.outcome]} {formatClock(block.run.finishedAt, now)}
								</span>
							</div>
						))}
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
								"absolute top-12 bottom-0 w-0",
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

					<div
						className="absolute top-10 bottom-6 w-0 text-live"
						style={{ left: `${nowPercent}%` }}
					>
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
				<details className="group">
					<summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-sm font-medium [&::-webkit-details-marker]:hidden">
						<ChevronRight
							aria-hidden
							className="size-4 transition-transform group-open:rotate-90"
						/>
						Start and finish of each plate
					</summary>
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
				</details>
			)}
		</Panel>
	)
}
