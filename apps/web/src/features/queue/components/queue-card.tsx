import { useSortable } from "@dnd-kit/react/sortable"
import { GripVertical } from "lucide-react"
import { FilamentWarnings } from "@/features/shared/components/filament-warnings"
import { SetupWarning } from "@/features/shared/components/setup-warning"
import { Button } from "@/features/shared/ui/button"
import { formatClock, formatDay, formatMinutes } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { QueueEntry } from "@/models/queue-entry"
import { useUpdateQueueEntryStatus } from "@/services/api/queue/use-update-queue-entry"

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
	const entry = props.entry
	const printing = entry.status === "printing"
	const sortable = useSortable({
		id: entry.id,
		index: props.index,
		group: props.group,
		type: props.group,
		accept: props.group,
		disabled: printing,
	})
	const updateStatus = useUpdateQueueEntryStatus({ optimistic: true })

	return (
		<li
			ref={sortable.ref}
			className={cn(
				"relative flex w-full flex-col tile sm:w-60",
				entry.late && "border-l-4 border-late",
				sortable.isDragging && "ring-2 ring-ring",
			)}
		>
			<div className="flex items-start justify-between gap-2 px-3 pt-3">
				<span className="type-sheet">{props.number}</span>
				<div className="flex items-center gap-2">
					{entry.late && <span className="text-sm font-medium text-late">Late</span>}
					{printing ? (
						<span className="text-sm font-medium text-live">On the bed</span>
					) : (
						<button
							type="button"
							ref={sortable.handleRef}
							className="-mr-2 -mt-1 flex size-11 cursor-grab touch-none items-center justify-center text-muted-foreground hover:text-foreground active:cursor-grabbing"
							aria-label={`Drag ${entry.title} to reorder`}
						>
							<GripVertical className="size-5" />
						</button>
					)}
				</div>
			</div>
			<div className="px-3 pb-2">
				<h3 className="type-title break-words">{entry.title}</h3>
				<p className="text-xs text-muted-foreground">{entry.designSlug ?? "outside fab"}</p>
			</div>
			<SetupWarning changes={entry.setupChanges} className="mx-3 mb-2" />
			<FilamentWarnings warnings={entry.filamentWarnings} className="mx-3 mb-2" />
			<dl className="px-3">
				<CardRow label="For" value={entry.orderId ? "order" : entry.purpose} />
				<CardRow label="Due" value={entry.dueOn ? formatDay(entry.dueOn) : "—"} late={entry.late} />
				<CardRow label="Finish" value={formatClock(entry.estimatedFinishAt)} late={entry.late} />
				<CardRow
					label="Time"
					value={entry.minutes === undefined ? "unknown" : formatMinutes(entry.minutes)}
				/>
			</dl>
			{entry.notes && <p className="px-3 pt-1 text-xs text-muted-foreground">{entry.notes}</p>}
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
