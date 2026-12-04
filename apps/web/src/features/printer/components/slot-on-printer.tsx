import { slotPrinterState } from "@/features/printer/slot-state"
import { useStudio } from "@/features/shared/use-studio"
import type { Filament } from "@/models/filament"
import type { PrinterSlot } from "@/models/printer-slot"
import { studioSlotOf } from "@/models/studio-job"
import { SlotFailure, StateLine } from "./slot-state-view"

interface SlotOnPrinterProps {
	slot: PrinterSlot
	filament: Filament | undefined
}

// Whether the printer holds the spool spooled records in the slot, which spooled sets on its own when the spool is chosen.
export function SlotOnPrinter(props: SlotOnPrinterProps) {
	const studio = useStudio()
	const slot = studioSlotOf(props.slot.slot)
	const write = slot === undefined ? undefined : studio.writeOf(slot)
	const state = slotPrinterState({
		slot: props.slot,
		filament: props.filament,
		write: write?.job,
		sending: write?.sending ?? false,
	})

	return (
		<div className="flex flex-col gap-2 pt-3">
			<StateLine state={state} />
			{state.kind === "failed" && (
				<SlotFailure
					failure={state.failure}
					onRetry={
						state.retry && slot !== undefined
							? studio.retryOf({ kind: "slot-set", slot })
							: undefined
					}
				/>
			)}
		</div>
	)
}
