import { useSortable } from "@dnd-kit/react/sortable"
import { GripVertical } from "lucide-react"
import { FilamentWarnings } from "@/features/shared/components/filament-warnings"
import { SetupWarning } from "@/features/shared/components/setup-warning"
import { Button } from "@/features/shared/ui/button"
import { formatClock, formatDay, formatMinutes } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { QueueEntry } from "@/models/queue-entry"
import { useUpdateQueueEntryStatus } from "@/services/api/queue/use-update-queue-entry"

interface QueueTicketProps {
	entry: QueueEntry
	number: number
	index: number
	group: string
}

interface TicketRowProps {
	label: string
	value: string
	late?: boolean
}

function TicketRow(props: TicketRowProps) {
	return (
		<div className="flex items-baseline justify-between gap-2 border-b border-dashed border-ticket-foreground/25 py-1 last:border-b-0">
			<dt className="text-xs uppercase text-ticket-foreground/60">{props.label}</dt>
			<dd className={cn("text-right text-sm font-medium", props.late && "font-semibold text-late")}>
				{props.value}
			</dd>
		</div>
	)
}

export function QueueTicket(props: QueueTicketProps) {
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
				"relative flex w-full flex-col bg-ticket text-ticket-foreground shadow-[0_1px_0_rgb(0_0_0/0.15),0_6px_14px_-8px_rgb(0_0_0/0.45)] sm:w-60",
				entry.late && "border-l-[6px] border-late",
				sortable.isDragging && "opacity-80 ring-2 ring-ring",
			)}
		>
			<div className="flex h-3 items-center justify-center bg-rail/70">
				<div className="h-1 w-10 rounded-full bg-background/60" />
			</div>
			<div className="flex items-start justify-between gap-2 px-3 pt-2">
				<span className="font-heading text-4xl font-bold leading-none">{props.number}</span>
				<div className="flex items-center gap-2">
					{entry.late && (
						<span className="font-heading text-lg font-bold uppercase tracking-wider text-late">
							Late
						</span>
					)}
					{printing ? (
						<span className="font-heading text-lg font-bold uppercase tracking-wider text-live">
							On the bed
						</span>
					) : (
						<button
							type="button"
							ref={sortable.handleRef}
							className="-mr-2 -mt-1 flex size-11 cursor-grab touch-none items-center justify-center text-ticket-foreground/50 hover:text-ticket-foreground active:cursor-grabbing"
							aria-label={`Drag ${entry.title} to reorder`}
						>
							<GripVertical className="size-5" />
						</button>
					)}
				</div>
			</div>
			<div className="px-3 pb-2">
				<h3 className="font-heading text-2xl font-bold leading-tight break-words">{entry.title}</h3>
				<p className="text-xs text-ticket-foreground/60">{entry.designSlug ?? "outside fab"}</p>
			</div>
			<SetupWarning changes={entry.setupChanges} className="mb-2" />
			<FilamentWarnings warnings={entry.filamentWarnings} className="mb-2" />
			<dl className="px-3">
				<TicketRow label="For" value={entry.orderId ? "order" : entry.purpose} />
				<TicketRow
					label="Due"
					value={entry.dueOn ? formatDay(entry.dueOn) : "—"}
					late={entry.late}
				/>
				<TicketRow label="Finish" value={formatClock(entry.estimatedFinishAt)} late={entry.late} />
				<TicketRow
					label="Time"
					value={entry.minutes === undefined ? "unknown" : formatMinutes(entry.minutes)}
				/>
			</dl>
			{entry.notes && <p className="px-3 pt-1 text-xs text-ticket-foreground/70">{entry.notes}</p>}
			<div className="mt-auto grid grid-cols-2 gap-2 p-3">
				<Button
					variant="outline"
					className="border-ticket-foreground/30 bg-transparent text-ticket-foreground"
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
