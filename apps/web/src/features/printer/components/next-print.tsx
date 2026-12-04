import { Check, X } from "lucide-react"
import { filamentChip } from "@/features/shared/slot-lines"
import { cn } from "@/lib/utils"
import type { QueueEntry } from "@/models/queue-entry"

interface NextPrintProps {
	entry: QueueEntry
}

// The filaments the next run needs against the slots as they are now, from the same slot lines the queue card warns with.
export function NextPrint(props: NextPrintProps) {
	const chips = props.entry.slotLines.map(filamentChip)

	if (chips.length === 0) return null

	return (
		<section aria-label="Next print" className="flex flex-wrap items-center gap-2 text-sm">
			<p className="font-medium">Next print: {props.entry.title} needs</p>
			<ul className="flex flex-wrap gap-2">
				{chips.map((chip) => (
					<li
						key={chip.text}
						className={cn(
							"rounded-md border px-2 py-1",
							chip.ready ? "border-border" : "border-late/50 text-late",
						)}
					>
						{chip.text}
						{chip.fix !== undefined && <span className="font-medium"> · {chip.fix}</span>}
						{chip.ready ? (
							<Check
								aria-label="ready"
								className="ml-1.5 inline size-4 align-text-bottom text-live"
							/>
						) : (
							<X aria-label="not ready" className="ml-1.5 inline size-4 align-text-bottom" />
						)}
					</li>
				))}
			</ul>
		</section>
	)
}
