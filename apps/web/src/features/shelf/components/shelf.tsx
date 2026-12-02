import { keepPreviousData, useQuery, useSuspenseQueries } from "@tanstack/react-query"
import { useState } from "react"
import { Panel } from "@/features/shared/components/panel"
import { AskedSlots } from "@/features/shelf/components/asked-slots"
import { RunningLow } from "@/features/shelf/components/running-low"
import { ShelfSearch } from "@/features/shelf/components/shelf-search"
import { SpoolCard } from "@/features/shelf/components/spool-card"
import { groupShelf } from "@/features/shelf/shelf-groups"
import { useDebounced } from "@/lib/use-debounced"
import { getFilamentsQueryOptions } from "@/services/api/filament/get-filaments-query-options"
import { getPrinterSlotsQueryOptions } from "@/services/api/printer-slot/get-printer-slots-query-options"
import { getColourNamesQueryOptions } from "@/services/api/spool/get-colour-names-query-options"
import { getReorderQueryOptions } from "@/services/api/spool/get-reorder-query-options"
import { getSpoolSearchQueryOptions } from "@/services/api/spool/get-spool-search-query-options"
import { getSpoolsQueryOptions } from "@/services/api/spool/get-spools-query-options"

const searchDelayMs = 250

const materialName = (material: string) => {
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

export function Shelf() {
	const [slots, spools, filaments, colourNames, reorder] = useSuspenseQueries({
		queries: [
			getPrinterSlotsQueryOptions(),
			getSpoolsQueryOptions(),
			getFilamentsQueryOptions(),
			getColourNamesQueryOptions(),
			getReorderQueryOptions(),
		],
	})
	const [text, setText] = useState("")
	const [includeEmpty, setIncludeEmpty] = useState(false)
	const words = useDebounced(text.trim(), searchDelayMs)
	const searching = words !== ""
	const found = useQuery({
		...getSpoolSearchQueryOptions(words),
		enabled: searching,
		placeholderData: keepPreviousData,
	})

	const shownSpools = searching ? (found.data ?? []) : spools.data
	const groups = groupShelf(shownSpools, filaments.data, slots.data, includeEmpty)
	const asked = slots.data.filter((slot) => slot.assignment === "asked")
	const spoolsById = new Map(spools.data.map((spool) => [spool.id, spool]))
	const filamentsByKey = new Map(filaments.data.map((filament) => [filament.key, filament]))
	const settled = !searching || (found.data !== undefined && !found.isPlaceholderData)

	return (
		<div className="flex flex-col gap-8">
			{asked.length > 0 && (
				<AskedSlots
					slots={asked}
					spoolsById={spoolsById}
					filamentsByKey={filamentsByKey}
					colourNames={colourNames.data}
				/>
			)}
			<RunningLow forecast={reorder.data} />
			<ShelfSearch
				text={text}
				includeEmpty={includeEmpty}
				onTextChange={setText}
				onIncludeEmptyChange={setIncludeEmpty}
			/>
			{groups.length === 0 && settled && (
				<p className="text-sm text-muted-foreground">
					{searching ? `No spool matches "${words}".` : "Every spool is empty."}
				</p>
			)}
			{groups.map((group) => (
				<Panel
					key={group.material}
					title={materialName(group.material)}
					aside={`${group.spools.length} ${group.spools.length === 1 ? "spool" : "spools"}, ${Math.round(group.grams).toLocaleString("en")} g`}
				>
					<ul className="-mb-3 grid grid-cols-2 gap-x-3 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">
						{group.spools.map((item) => (
							<SpoolCard
								key={item.spool.id}
								item={item}
								colourName={colourNames.data.filaments.get(item.spool.filamentKey)}
							/>
						))}
					</ul>
				</Panel>
			))}
		</div>
	)
}
