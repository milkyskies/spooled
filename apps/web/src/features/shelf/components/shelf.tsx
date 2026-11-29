import { useSuspenseQueries } from "@tanstack/react-query"
import { Panel } from "@/features/shared/components/panel"
import { AskedSlots } from "@/features/shelf/components/asked-slots"
import { SpoolCard } from "@/features/shelf/components/spool-card"
import { groupShelf, type MaterialGroup } from "@/features/shelf/shelf-groups"
import { getFilamentsQueryOptions } from "@/services/api/filament/get-filaments-query-options"
import { getPrinterSlotsQueryOptions } from "@/services/api/printer-slot/get-printer-slots-query-options"
import { getSpoolsQueryOptions } from "@/services/api/spool/get-spools-query-options"

const materialName = (material: MaterialGroup["material"]) => {
	switch (material) {
		case "PLA_SUPPORT":
			return "PLA support"
		case "UNKNOWN":
			return "Unknown material"
		case "OTHER":
			return "Other"
		case "PLA":
		case "PETG":
		case "TPU":
			return material
		default: {
			const exhaustive: never = material

			return exhaustive
		}
	}
}

export function Shelf() {
	const [slots, spools, filaments] = useSuspenseQueries({
		queries: [getPrinterSlotsQueryOptions(), getSpoolsQueryOptions(), getFilamentsQueryOptions()],
	})

	const groups = groupShelf(spools.data, filaments.data, slots.data)
	const asked = slots.data.filter((slot) => slot.assignment === "asked")
	const spoolsById = new Map(spools.data.map((spool) => [spool.id, spool]))
	const filamentsByKey = new Map(filaments.data.map((filament) => [filament.key, filament]))

	return (
		<div className="flex flex-col gap-8">
			{asked.length > 0 && (
				<AskedSlots slots={asked} spoolsById={spoolsById} filamentsByKey={filamentsByKey} />
			)}
			{groups.length === 0 && (
				<p className="text-sm text-muted-foreground">Every spool is empty.</p>
			)}
			{groups.map((group) => (
				<Panel
					key={group.material}
					title={materialName(group.material)}
					aside={`${group.spools.length} ${group.spools.length === 1 ? "spool" : "spools"}, ${Math.round(group.grams).toLocaleString("en")} g`}
				>
					<ul className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">
						{group.spools.map((item) => (
							<SpoolCard key={item.spool.id} item={item} />
						))}
					</ul>
				</Panel>
			))}
		</div>
	)
}
