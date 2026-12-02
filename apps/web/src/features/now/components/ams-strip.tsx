import { useSuspenseQueries } from "@tanstack/react-query"
import { mismatchText } from "@/features/now/slot-mismatch-wording"
import { swatchBackground } from "@/lib/swatch-background"
import { cn } from "@/lib/utils"
import type { Filament } from "@/models/filament"
import type { SlotAssignment } from "@/models/printer-slot"
import { getFilamentsQueryOptions } from "@/services/api/filament/get-filaments-query-options"
import { getPrinterSlotsQueryOptions } from "@/services/api/printer-slot/get-printer-slots-query-options"
import { getSlotMismatchesQueryOptions } from "@/services/api/printer-slot/get-slot-mismatches-query-options"
import { getColourNamesQueryOptions } from "@/services/api/spool/get-colour-names-query-options"
import { getSpoolsQueryOptions } from "@/services/api/spool/get-spools-query-options"

const lowGrams = 150

const slotLabel = (
	filament: Filament | undefined,
	assignment: SlotAssignment,
	colourName: string | undefined,
) => {
	if (filament) return filament.name
	if (assignment === "asked") return "Which spool?"

	return colourName ?? "Empty"
}

export function AmsStrip() {
	const [slots, spools, filaments, colourNames, mismatches] = useSuspenseQueries({
		queries: [
			getPrinterSlotsQueryOptions(),
			getSpoolsQueryOptions(),
			getFilamentsQueryOptions(),
			getColourNamesQueryOptions(),
			getSlotMismatchesQueryOptions(),
		],
	})

	if (slots.data.length === 0) {
		return <p className="text-sm text-muted-foreground">No slots reported yet.</p>
	}

	const spoolsById = new Map(spools.data.map((spool) => [spool.id, spool]))
	const mismatchesBySlot = new Map(mismatches.data.map((mismatch) => [mismatch.slot, mismatch]))
	const filamentsByKey = new Map(filaments.data.map((filament) => [filament.key, filament]))

	return (
		<ul className="grid grid-cols-4 gap-2">
			{slots.data.map((slot) => {
				const spool = slot.spoolId ? spoolsById.get(slot.spoolId) : undefined
				const filament = slot.filamentKey ? filamentsByKey.get(slot.filamentKey) : undefined
				const colour = filament?.colourHex ?? slot.reportedColourHex
				const mismatch = mismatchesBySlot.get(slot.slot)
				const low = spool !== undefined && spool.remainingGrams < lowGrams

				return (
					<li key={slot.slot} className="flex min-w-0 flex-col gap-1">
						<div
							className="h-10 rounded-sm border border-foreground/20"
							style={{
								background: swatchBackground(colour, filament?.speckleColourHex),
							}}
							title={filament ? `${filament.brand} ${filament.name}` : "Empty"}
						/>
						<span className="text-xs text-muted-foreground">{slot.slot}</span>
						<span className="line-clamp-2 text-xs leading-snug break-words" title={filament?.name}>
							{slotLabel(filament, slot.assignment, colourNames.data.slots.get(slot.slot))}
						</span>
						<span className={cn("text-sm font-medium", low && "text-late")}>
							{spool ? `${Math.round(spool.remainingGrams)} g` : "—"}
						</span>
						{slot.checking && <span className="text-xs text-muted-foreground">Checking</span>}
						{mismatch && (
							<span className="text-xs leading-snug break-words text-late">
								{mismatchText(mismatch)}
							</span>
						)}
					</li>
				)
			})}
		</ul>
	)
}
