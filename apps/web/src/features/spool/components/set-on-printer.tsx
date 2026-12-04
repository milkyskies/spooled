import { StudioButton } from "@/features/shared/components/studio-button"
import { pendingWords, slotTitle } from "@/features/shared/studio-wording"
import { useStudio } from "@/features/shared/use-studio"
import { studioSlotOf } from "@/models/studio-job"

interface SetOnPrinterProps {
	slotName: string
	spoolId: string
}

// After the spool is picked for a slot, Studio sets the slot to the spool's preset, so the printer's screen and Studio show the same spool as spooled.
export function SetOnPrinter(props: SetOnPrinterProps) {
	const studio = useStudio()
	const slot = studioSlotOf(props.slotName)

	if (slot === undefined) return null

	const target = { kind: "slot-set", slot } as const

	return (
		<div className="pt-3">
			<StudioButton
				label={`Set on printer too · ${slotTitle(slot)}`}
				pendingLabel={pendingWords(target)}
				state={studio.stateOf(target)}
				onPress={() =>
					studio.run({
						kind: "slot-set",
						slot,
						filament: { kind: "spool", spoolId: props.spoolId },
					})
				}
				onRetry={studio.retryOf(target)}
			/>
		</div>
	)
}
