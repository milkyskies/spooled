import { DragDropProvider } from "@dnd-kit/react"
import { isSortable } from "@dnd-kit/react/sortable"
import { addDays } from "date-fns"
import { formatDay, japanDay } from "@/lib/format"
import { useMediaQuery } from "@/lib/use-media-query"
import { cn } from "@/lib/utils"
import { usePinQueueEntry } from "@/services/api/queue/use-pin-queue-entry"
import { pinAfterMove, type QueueDay } from "../queue-days"
import { QueueCard } from "./queue-card"
import { QueueRow, rowColumns } from "./queue-row"

// Tailwind's xl breakpoint, where the sidebar and the printer rail are both on screen.
const rowsQuery = "(min-width: 1280px)"

interface QueueDayGroupProps {
	day: QueueDay
	firstNumber: number
	// Runs waiting in the days before this one, so a drag pins the run to its place in the whole queue.
	waitingBefore: number
}

const dayHeading = (startsOn: string, now: Date) => {
	if (startsOn === japanDay(now)) return `${formatDay(startsOn)} · today`
	if (startsOn === japanDay(addDays(now, 1))) return `${formatDay(startsOn)} · tomorrow`

	return formatDay(startsOn)
}

export function QueueDayGroup(props: QueueDayGroupProps) {
	const pin = usePinQueueEntry({ optimistic: true })
	const group = props.day.startsOn
	const asRows = useMediaQuery(rowsQuery)
	const heading = dayHeading(props.day.startsOn, new Date())

	return (
		<section className="@container flex min-w-0 flex-col gap-2">
			{asRows ? (
				<div className={cn(rowColumns, "px-1 pr-2 text-xs text-muted-foreground")}>
					<h3 className="col-span-4 text-sm font-medium text-foreground">{heading}</h3>
					<span className="hidden @3xl:block">For</span>
					<span className="hidden @3xl:block">Due</span>
					<span>Start – finish</span>
					<span className="hidden @3xl:block">Time</span>
					<span>Readiness</span>
				</div>
			) : (
				<h3 className="text-sm font-medium">{heading}</h3>
			)}
			<DragDropProvider
				onDragEnd={(event) => {
					if (event.canceled) return

					const source = event.operation.source

					if (!isSortable(source)) return

					const change = pinAfterMove(
						props.day.entries,
						props.waitingBefore,
						source.initialIndex,
						source.index,
					)

					if (change) pin.mutate(change)
				}}
			>
				{asRows ? (
					<ol className="flex flex-col gap-1.5">
						{props.day.entries.map((entry, index) => (
							<QueueRow
								key={entry.id}
								entry={entry}
								number={props.firstNumber + index}
								index={index}
								group={group}
							/>
						))}
					</ol>
				) : (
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
				)}
			</DragDropProvider>
		</section>
	)
}
