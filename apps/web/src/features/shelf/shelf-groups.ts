import type { Filament, FilamentMaterial } from "@/models/filament"
import type { PrinterSlot } from "@/models/printer-slot"
import type { Spool } from "@/models/spool"

export interface ShelfSpool {
	readonly spool: Spool
	readonly filament: Filament | undefined
	readonly slot: string | undefined
}

export interface MaterialGroup {
	readonly material: FilamentMaterial | "UNKNOWN"
	readonly spools: ReadonlyArray<ShelfSpool>
	readonly grams: number
}

const materialOrder: ReadonlyArray<MaterialGroup["material"]> = [
	"PLA",
	"PETG",
	"TPU",
	"PLA_SUPPORT",
	"OTHER",
	"UNKNOWN",
]

export const groupShelf = (
	spools: ReadonlyArray<Spool>,
	filaments: ReadonlyArray<Filament>,
	slots: ReadonlyArray<PrinterSlot>,
): ReadonlyArray<MaterialGroup> => {
	const filamentsByKey = new Map(filaments.map((filament) => [filament.key, filament]))
	const slotsBySpool = new Map(
		slots.flatMap((slot) => (slot.spoolId ? [[slot.spoolId, slot.slot] as const] : [])),
	)

	const shelf = spools
		.filter((spool) => spool.status !== "empty")
		.map((spool) => ({
			spool,
			filament: filamentsByKey.get(spool.filamentKey),
			slot: slotsBySpool.get(spool.id),
		}))

	return materialOrder.flatMap((material) => {
		const members = shelf
			.filter((item) => (item.filament?.material ?? "UNKNOWN") === material)
			.toSorted((left, right) =>
				(left.filament?.name ?? left.spool.filamentKey).localeCompare(
					right.filament?.name ?? right.spool.filamentKey,
				),
			)

		if (members.length === 0) return []

		return [
			{
				material,
				spools: members,
				grams: members.reduce((total, item) => total + item.spool.remainingGrams, 0),
			},
		]
	})
}
