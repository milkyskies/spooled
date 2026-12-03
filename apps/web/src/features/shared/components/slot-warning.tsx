import { TriangleAlert } from "lucide-react"
import { Warning } from "@/features/shared/components/warning"
import { slotWarnings } from "@/features/shared/slot-lines"
import type { SlotLine } from "@/models/slot-line"

interface SlotWarningProps {
	lines: ReadonlyArray<SlotLine>
	className?: string | undefined
}

// Only warns. A print started in Studio is never stopped for it.
export function SlotWarning(props: SlotWarningProps) {
	const warnings = slotWarnings(props.lines)

	if (warnings.length === 0) return null

	return (
		<Warning icon={TriangleAlert} title="Filament may run out" className={props.className}>
			{warnings.map((warning) => (
				<li key={warning}>{warning}</li>
			))}
		</Warning>
	)
}
