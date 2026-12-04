import type { Filament } from "@/models/filament"
import type { PrinterSlot } from "@/models/printer-slot"
import type { Spool } from "@/models/spool"

export interface ShelfSpool {
	readonly spool: Spool
	readonly filament: Filament | undefined
	readonly slot: string | undefined
}

export interface MaterialGroup {
	readonly material: string
	readonly spools: ReadonlyArray<ShelfSpool>
	readonly grams: number
}

const leadingMaterials: ReadonlyArray<string> = ["PLA", "PETG", "TPU", "PLA_SUPPORT"]
const trailingMaterials: ReadonlyArray<string> = ["OTHER", "UNKNOWN"]

export interface ShelfFilter {
	readonly material: string | undefined
	readonly inSlot: boolean
}

export const materialOf = (item: ShelfSpool) => item.filament?.material ?? "UNKNOWN"

export const materialName = (material: string) => {
	switch (material) {
		case "PLA_SUPPORT":
			return "PLA support"
		case "UNKNOWN":
			return "Unknown material"
		case "OTHER":
			return "Other"
		default:
			return material
	}
}

const orderMaterials = (shelf: ReadonlyArray<ShelfSpool>) => {
	const others = [...new Set(shelf.map(materialOf))]
		.filter(
			(material) => !leadingMaterials.includes(material) && !trailingMaterials.includes(material),
		)
		.toSorted((left, right) => left.localeCompare(right))

	return [...leadingMaterials, ...others, ...trailingMaterials]
}

export const shelfSpoolOf = (
	spool: Spool,
	filaments: ReadonlyArray<Filament>,
	slots: ReadonlyArray<PrinterSlot>,
): ShelfSpool => ({
	spool,
	filament: filaments.find((filament) => filament.key === spool.filamentKey),
	slot: slots.find((slot) => slot.spoolId === spool.id)?.slot,
})

export const filterShelf = (
	groups: ReadonlyArray<MaterialGroup>,
	filter: ShelfFilter,
): ReadonlyArray<ShelfSpool> =>
	groups
		.filter((group) => filter.material === undefined || group.material === filter.material)
		.flatMap((group) => group.spools)
		.filter((item) => !filter.inSlot || item.slot !== undefined)

export const groupShelf = (
	spools: ReadonlyArray<Spool>,
	filaments: ReadonlyArray<Filament>,
	slots: ReadonlyArray<PrinterSlot>,
	includeEmpty = false,
): ReadonlyArray<MaterialGroup> => {
	const filamentsByKey = new Map(filaments.map((filament) => [filament.key, filament]))
	const slotsBySpool = new Map(
		slots.flatMap((slot) => (slot.spoolId ? [[slot.spoolId, slot.slot] as const] : [])),
	)

	const shelf = spools
		.filter((spool) => includeEmpty || spool.status !== "empty")
		.map((spool) => ({
			spool,
			filament: filamentsByKey.get(spool.filamentKey),
			slot: slotsBySpool.get(spool.id),
		}))

	return orderMaterials(shelf).flatMap((material) => {
		const members = shelf
			.filter((item) => materialOf(item) === material)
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
