import { useSortable } from "@dnd-kit/react/sortable"
import { GripVertical } from "lucide-react"
import { useRunChanges } from "@/features/queue/use-run-changes"
import { PlatePicture } from "@/features/shared/components/plate-picture"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { formatClock, formatDay, formatMinutes } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { QueueEntry } from "@/models/queue-entry"
import { useUpdateQueueEntryStatus } from "@/services/api/queue/use-update-queue-entry"
import { queueRunId } from "../queue-days"
import { lateText } from "../run-plan-wording"
import { RunPin } from "./run-pin"
import { RunReadiness } from "./run-readiness"
import { RunStart } from "./run-start"
import { RunTicks } from "./run-ticks"
import { RunVersionLabel } from "./run-version"

interface QueueCardProps {
	entry: QueueEntry
	number: number
	index: number
	group: string
}

interface CardRowProps {
	label: string
	value: string
	late?: boolean
}

function CardRow(props: CardRowProps) {
	return (
		<div className="flex items-baseline justify-between gap-2 border-b py-1 last:border-b-0">
			<dt className="text-xs text-muted-foreground">{props.label}</dt>
			<dd className={cn("text-right text-sm font-medium", props.late && "font-medium text-late")}>
				{props.value}
			</dd>
		</div>
	)
}

export function QueueCard(props: QueueCardProps) {
	const run = useRunChanges(props.entry)
	const entry = run.entry
	const printing = entry.status === "printing"
	const sortable = useSortable({
		id: entry.id,
		index: props.index,
		group: props.group,
		type: props.group,
		accept: props.group,
		disabled: { draggable: printing, droppable: false },
	})
	const updateStatus = useUpdateQueueEntryStatus({ optimistic: true })

	return (
		<li
			ref={sortable.ref}
			id={queueRunId(entry.id)}
			className={cn(
				"scroll-mt-24 data-selected:ring-2 data-selected:ring-ring",
				"relative flex w-full flex-col tile",
				entry.late && "border-l-4 border-late",
				sortable.isDragging && "ring-2 ring-ring",
			)}
		>
			<div className="flex items-start justify-between gap-2 px-3 pt-3">
				<span className="type-sheet">{props.number}</span>
				<div className="flex items-center gap-2">
					{entry.late && <span className="text-sm font-medium text-late">{lateText(entry)}</span>}
					{printing && <span className="text-sm font-medium text-live">On the bed</span>}
					{/* The handle stays mounted while printing because dnd-kit turns a card without one into a disabled button around its ticks. */}
					<button
						type="button"
						ref={sortable.handleRef}
						hidden={printing}
						className="-mr-2 -mt-1 flex size-11 cursor-grab touch-none items-center justify-center text-muted-foreground hover:text-foreground active:cursor-grabbing"
						aria-label={`Drag ${entry.title} to pin its place`}
					>
						<GripVertical className="size-5" />
					</button>
				</div>
			</div>
			<div className="flex items-start gap-3 px-3 pb-2">
				<PlatePicture plateId={entry.plateId} name={entry.title} size="card" />
				<div className="min-w-0">
					<h3 className="type-title break-words">{entry.title}</h3>
					<p className="text-xs text-muted-foreground">{entry.designSlug ?? "outside fab"}</p>
					<RunVersionLabel entry={entry} className="block text-xs" />
				</div>
			</div>
			<RunReadiness entry={entry} onChange={run.change} />
			<dl className="px-3">
				<CardRow label="For" value={entry.orderId ? "order" : entry.purpose} />
				<CardRow label="Due" value={entry.dueOn ? formatDay(entry.dueOn) : "—"} late={entry.late} />
				<CardRow label="Start" value={formatClock(entry.estimatedStartAt)} />
				<CardRow label="Finish" value={formatClock(entry.estimatedFinishAt)} late={entry.late} />
				<CardRow
					label="Time"
					value={entry.minutes === undefined ? "unknown" : formatMinutes(entry.minutes)}
				/>
			</dl>
			{entry.pin && (
				<div className="px-3 pt-2">
					<RunPin entry={entry} />
				</div>
			)}
			{entry.notes && <p className="px-3 pt-1 text-xs text-muted-foreground">{entry.notes}</p>}
			<RunTicks entry={entry} number={props.number} onChange={run.change} />
			<RunStart entry={entry} />
			{run.failed && (
				<p role="alert" className="px-3 pt-1 text-sm font-medium text-late">
					{problemText("The change was not saved", run.failed)}
				</p>
			)}
			<div className="mt-auto grid grid-cols-2 gap-2 p-3">
				<Button
					variant="outline"
					disabled={updateStatus.isPending}
					onClick={() => updateStatus.mutate({ id: entry.id, status: "cancelled" })}
				>
					Cancel
				</Button>
				<Button
					disabled={updateStatus.isPending}
					onClick={() => updateStatus.mutate({ id: entry.id, status: "done" })}
				>
					Done
				</Button>
			</div>
		</li>
	)
}
