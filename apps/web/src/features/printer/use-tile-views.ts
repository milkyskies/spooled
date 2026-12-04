import { useSuspenseQueries } from "@tanstack/react-query"
import { mismatchText } from "@/features/printer/slot-mismatch-wording"
import {
	type SlotPrinterState,
	type SlotTile,
	slotPrinterState,
	slotTiles,
} from "@/features/printer/slot-state"
import { useStudio } from "@/features/shared/use-studio"
import type { Filament } from "@/models/filament"
import type { PrinterSlot } from "@/models/printer-slot"
import type { NozzlePosition } from "@/models/printer-status"
import type { Spool } from "@/models/spool"
import { getFilamentsQueryOptions } from "@/services/api/filament/get-filaments-query-options"
import { getPrinterStatusQueryOptions } from "@/services/api/printer/get-printer-status-query-options"
import { getPrinterSlotsQueryOptions } from "@/services/api/printer-slot/get-printer-slots-query-options"
import { getSlotMismatchesQueryOptions } from "@/services/api/printer-slot/get-slot-mismatches-query-options"
import { getColourNamesQueryOptions } from "@/services/api/spool/get-colour-names-query-options"
import { getSpoolsQueryOptions } from "@/services/api/spool/get-spools-query-options"

export const lowGrams = 150

// Everything one tile shows, gathered from the slot list, the spools and the printer's report.
export interface TileView {
	readonly tile: SlotTile
	readonly slot: PrinterSlot | undefined
	readonly spool: Spool | undefined
	readonly filament: Filament | undefined
	readonly label: string
	readonly colourHex: string | undefined
	readonly nozzle: NozzlePosition | undefined
	readonly state: SlotPrinterState
	readonly mismatch: string | undefined
}

const labelOf = (
	slot: PrinterSlot | undefined,
	filament: Filament | undefined,
	colourName: string | undefined,
) => {
	if (filament !== undefined) return filament.name

	if (slot?.assignment === "asked") return "Which spool?"

	if (slot?.reportedMaterial !== undefined)
		return colourName === undefined
			? slot.reportedMaterial
			: `${colourName} ${slot.reportedMaterial}`

	return "Empty"
}

export const useTileViews = () => {
	const [slots, spools, filaments, colourNames, mismatches, status] = useSuspenseQueries({
		queries: [
			getPrinterSlotsQueryOptions(),
			getSpoolsQueryOptions(),
			getFilamentsQueryOptions(),
			getColourNamesQueryOptions(),
			getSlotMismatchesQueryOptions(),
			getPrinterStatusQueryOptions(),
		],
	})
	const studio = useStudio()
	const slotsByName = new Map(slots.data.map((slot) => [slot.slot, slot]))
	const spoolsById = new Map(spools.data.map((spool) => [spool.id, spool]))
	const filamentsByKey = new Map(filaments.data.map((filament) => [filament.key, filament]))
	const mismatchesBySlot = new Map(mismatches.data.map((mismatch) => [mismatch.slot, mismatch]))

	const views = slotTiles(slots.data).map((tile): TileView => {
		const slot = slotsByName.get(tile.name)
		const spool = slot?.spoolId === undefined ? undefined : spoolsById.get(slot.spoolId)
		const filament =
			slot?.filamentKey === undefined ? undefined : filamentsByKey.get(slot.filamentKey)
		const write = tile.studio === undefined ? undefined : studio.writeOf(tile.studio)
		const mismatch = mismatchesBySlot.get(tile.name)

		return {
			tile,
			slot,
			spool,
			filament,
			label: labelOf(slot, filament, colourNames.data.slots.get(tile.name)),
			colourHex: filament?.colourHex ?? slot?.reportedColourHex,
			nozzle: status.data.feeds.find((feed) => feed.slot === tile.name)?.nozzle,
			state: slotPrinterState({
				slot,
				filament,
				write: write?.job,
				sending: write?.sending ?? false,
			}),
			mismatch: mismatch === undefined ? undefined : mismatchText(mismatch),
		}
	})

	return { views, status: status.data, studio }
}
