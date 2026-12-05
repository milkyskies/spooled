import { TriangleAlert } from "lucide-react"
import { Warning } from "@/features/shared/components/warning"
import { outsideNote, slotWarnings } from "@/features/shared/slot-lines"
import { cn } from "@/lib/utils"
import type { SlotLine } from "@/models/slot-line"

interface SlotWarningProps {
	lines: ReadonlyArray<SlotLine>
	className?: string | undefined
}

// Only warns. A print started in Studio is never stopped for it. A print started outside spooled gets a note instead, because spooled has no plate to check it against.
export function SlotWarning(props: SlotWarningProps) {
	const warnings = slotWarnings(props.lines)
	const note = outsideNote(props.lines)

	if (note !== undefined) {
		return <p className={cn("text-sm text-muted-foreground", props.className)}>{note}</p>
	}

	if (warnings.length === 0) return null

	return (
		<Warning icon={TriangleAlert} title="Filament may run out" className={props.className}>
			{warnings.map((warning) => (
				<li key={warning}>{warning}</li>
			))}
		</Warning>
	)
}
