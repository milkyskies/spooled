import { useSuspenseQueries } from "@tanstack/react-query"
import { format } from "date-fns"
import { ChevronRight, Pin } from "lucide-react"
import { type MouseEvent, useRef } from "react"
import {
	awaySpans,
	dayWindow,
	hourTicks,
	layoutBlocks,
	layoutOutsidePrint,
	layoutPins,
	layoutPrinted,
	layoutSpans,
	type PrintedRun,
	percentOf,
	recentlyPrinted,
} from "@/features/day/day-layout"
import { useNow } from "@/features/day/use-now"
import { useStripDrag } from "@/features/day/use-strip-drag"
import { RunPin } from "@/features/queue/components/run-pin"
import { queueRunId } from "@/features/queue/queue-days"
import { lateText } from "@/features/queue/run-plan-wording"
import { Panel } from "@/features/shared/components/panel"
import { problemText } from "@/features/shared/problem-text"
import { formatClock, formatDay, formatMinutes } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PrintJob } from "@/models/print-job"
import { getPrintJobsQueryOptions } from "@/services/api/print-job/get-print-jobs-query-options"
import { getQueueDayQueryOptions } from "@/services/api/queue/get-queue-day-query-options"
import { usePinQueueEntry } from "@/services/api/queue/use-pin-queue-entry"
import { OutsideCard, PrintedCard, RunCard, StripCard } from "./strip-card"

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
						plateId: job.plateId,
						designSlug: job.designSlug,
						startedAt: job.startedAt,
						finishedAt: job.finishedAt,
						outcome: job.outcome,
					},
				],
	)

// A click with a mouse picks the run out in the queue below. A tap only opens the card, because a phone has no hover.
const selectInQueue = (event: MouseEvent, id: string) => {
	const native = event.nativeEvent

	if ("pointerType" in native && native.pointerType !== "mouse") return

	const row = document.getElementById(queueRunId(id))

	if (!row) return

	row.scrollIntoView({ behavior: "smooth", block: "center" })
	row.dataset.selected = "true"
	window.setTimeout(() => delete row.dataset.selected, 2000)
}

const outcomeWords: Record<PrintedRun["outcome"], string> = {
	success: "printed",
	failed: "failed",
	cancelled: "cancelled",
}

export function DayStrip() {
	const [queue, jobs] = useSuspenseQueries({
		queries: [getQueueDayQueryOptions(), getPrintJobsQueryOptions()],
	})
	const { entries, idle, hoursStart, hoursEnd, outsidePrint } = queue.data
	const now = useNow(60_000)
	const track = useRef<HTMLDivElement>(null)
	const pin = usePinQueueEntry()

	const printed = recentlyPrinted(printedRuns(jobs.data), now)
	const span = dayWindow(now, entries, printed, outsidePrint)
	const { drag, handlers, endedDrag } = useStripDrag({
		track,
		window: span,
		onDrop: (id, notBefore) => pin.mutate({ id, pin: { kind: "startAt", notBefore } }),
	})
	const blocks = layoutBlocks(entries, span, now)
	const away = layoutSpans(awaySpans(span, hoursStart, hoursEnd), span)
	const idleBlocks = layoutSpans(idle, span)
	const printedBlocks = layoutPrinted(printed, span)
	const outsideBlock = layoutOutsidePrint(outsidePrint, span, now)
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

					<div ref={track} className="relative h-24 rounded-md bg-muted">
						{away.map((block) => (
							<StripCard
								key={block.span.startAt.toISOString()}
								label={`You're away ${hoursEnd} to ${hoursStart}`}
								className="@container absolute inset-y-0 flex items-end justify-end overflow-hidden bg-foreground/10 px-1.5 pb-0.5 bg-[repeating-linear-gradient(135deg,transparent_0_6px,var(--color-background)_6px_7px)]"
								style={{ left: `${block.leftPercent}%`, width: `${block.widthPercent}%` }}
								card={
									<>
										<p className="font-medium">
											You're away {hoursEnd} to {hoursStart}
										</p>
										<p className="text-muted-foreground">
											No run starts now. A run started before {hoursEnd} prints on.
										</p>
									</>
								}
							>
								<span className="truncate text-xs text-muted-foreground @max-[4.5rem]:hidden">
									you're away
								</span>
							</StripCard>
						))}
						{idleBlocks.map((block) => (
							<StripCard
								key={block.span.startAt.toISOString()}
								label={`Idle ${formatClock(block.span.startAt, now)} to ${formatClock(block.span.endAt, now)}`}
								className="@container absolute top-2 bottom-2 flex items-center overflow-hidden rounded-sm border border-dashed border-input px-1.5"
								style={{ left: `${block.leftPercent}%`, width: `${block.widthPercent}%` }}
								card={
									<>
										<p className="font-medium">
											Idle {formatClock(block.span.startAt, now)} to{" "}
											{formatClock(block.span.endAt, now)}
										</p>
										<p className="text-muted-foreground">
											The printer waits for a run pinned to a later start. No other run fits before
											it.
										</p>
									</>
								}
							>
								<span className="truncate text-xs text-muted-foreground @max-[3rem]:hidden">
									idle
								</span>
							</StripCard>
						))}
						{printedBlocks.map((block) => (
							<StripCard
								key={block.run.id}
								label={`${block.run.title}, ${outcomeWords[block.run.outcome]} ${formatClock(block.run.finishedAt, now)}`}
								className={cn(
									"@container absolute top-2 bottom-2 flex min-w-0 flex-col justify-center overflow-hidden border-l-2 border-background bg-input/40 px-2",
									block.run.outcome !== "success" && "text-late",
								)}
								style={{ left: `${block.leftPercent}%`, width: `${block.widthPercent}%` }}
								card={<PrintedCard run={block.run} now={now} />}
							>
								<span className="truncate text-xs font-medium @max-[4rem]:hidden">
									{block.run.title}
								</span>
								<span className="truncate text-xs @max-[6rem]:hidden">
									{outcomeWords[block.run.outcome]} {formatClock(block.run.finishedAt, now)}
								</span>
							</StripCard>
						))}
						{outsideBlock && (
							<StripCard
								label={`${outsideBlock.print.plate ?? "Print on the printer"}, ${outsideBlock.print.paused ? "paused" : `ends ${formatClock(outsideBlock.print.endsAt, now)}`}`}
								className="@container absolute top-2 bottom-2 flex min-w-0 flex-col justify-center overflow-hidden border-l-2 border-input bg-background px-2"
								style={{
									left: `${outsideBlock.leftPercent}%`,
									width: `${outsideBlock.widthPercent}%`,
								}}
								card={<OutsideCard print={outsideBlock.print} now={now} />}
							>
								<div
									className="absolute inset-y-0 left-0 bg-input"
									style={{ width: `${outsideBlock.donePercent}%` }}
								/>
								<span className="relative truncate text-xs font-medium text-live">
									{outsideBlock.print.paused ? "Paused" : "Printing"}
								</span>
								<span className="relative truncate text-xs @max-[6rem]:hidden">
									{outsideBlock.print.plate ?? "Print on the printer"}
								</span>
							</StripCard>
						)}
						{blocks.map((block) => {
							const printing = block.entry.status === "printing"
							const dragged = drag?.id === block.entry.id
							const left = dragged ? percentOf(span, drag.startAt) : block.leftPercent

							return (
								<StripCard
									key={block.entry.id}
									label={`${block.number}. ${block.entry.title}, ${formatClock(block.startsAt, now)} to ${formatClock(block.entry.estimatedFinishAt, now)}`}
									card={<RunCard entry={block.entry} now={now} />}
									triggerProps={{
										...(printing ? {} : handlers(block.entry.id, block.startsAt)),
										onClick: (event: MouseEvent) => {
											if (!endedDrag()) selectInQueue(event, block.entry.id)
										},
									}}
									className={cn(
										"@container absolute top-2 bottom-2 flex min-w-0 flex-col justify-center overflow-hidden border-l-2 px-2 select-none",
										block.entry.late
											? "border-background bg-late text-background"
											: "border-input bg-background",
										!printing && "cursor-grab active:cursor-grabbing",
										dragged && "z-10 ring-2 ring-ring",
									)}
									style={{ left: `${left}%`, width: `${block.widthPercent}%` }}
								>
									{block.donePercent > 0 ? (
										<div
											className="absolute inset-y-0 left-0 bg-input"
											style={{ width: `${block.donePercent}%` }}
										/>
									) : null}
									<span className="relative flex items-center gap-1">
										<span className="type-title">{block.number}</span>
										{block.entry.pin && <Pin aria-hidden className="size-3.5 shrink-0" />}
									</span>
									<span className="relative truncate text-xs @max-[6rem]:hidden">
										{dragged ? `start ${formatClock(drag.startAt, now)}` : block.entry.title}
									</span>
								</StripCard>
							)
						})}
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

			{blocks.some((block) => block.entry.status !== "printing") && (
				<p className="text-xs text-muted-foreground">
					Drag a run to pin its start. On a phone, hold it first. Runs start only in your hours.
				</p>
			)}

			{pin.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{problemText("The run did not move", pin.error)}
				</p>
			)}

			{fromLastReport ? (
				<p className="text-sm text-muted-foreground">
					The printer is paused or not reporting, so these times are estimates from its last report.
				</p>
			) : null}

			{blocks.length === 0 ? (
				<p className="text-sm text-muted-foreground">Nothing queued.</p>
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
							<li
								key={block.entry.id}
								className="flex flex-wrap items-baseline gap-x-3 py-2 text-sm"
							>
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
									{block.entry.late && ` · ${lateText(block.entry)}`}
								</span>
								{block.entry.pin && (
									<div className="basis-full pt-1 pl-9">
										<RunPin entry={block.entry} />
									</div>
								)}
							</li>
						))}
					</ol>
				</details>
			)}
		</Panel>
	)
}
