import { keepPreviousData, useQuery, useSuspenseQueries } from "@tanstack/react-query"
import { type ReactNode, useState } from "react"
import type { SelectedBy } from "@/features/shared/components/data-table"
import { ListDetail } from "@/features/shared/components/list-detail"
import { AskedSlots } from "@/features/shelf/components/asked-slots"
import { ShelfFilters } from "@/features/shelf/components/shelf-filters"
import { SpoolDetail } from "@/features/shelf/components/spool-detail"
import { SpoolTable } from "@/features/shelf/components/spool-table"
import { filterShelf, groupShelf, shelfSpoolOf } from "@/features/shelf/shelf-groups"
import { useDebounced } from "@/lib/use-debounced"
import { getFilamentsQueryOptions } from "@/services/api/filament/get-filaments-query-options"
import { getPrinterSlotsQueryOptions } from "@/services/api/printer-slot/get-printer-slots-query-options"
import { getColourNamesQueryOptions } from "@/services/api/spool/get-colour-names-query-options"
import { getSpoolSearchQueryOptions } from "@/services/api/spool/get-spool-search-query-options"
import { getSpoolsQueryOptions } from "@/services/api/spool/get-spools-query-options"

const searchDelayMs = 250

interface ShelfProps {
	selectedId: string | undefined
	onSelect: (id: string, selectedBy: SelectedBy) => void
	onClose: () => void
	// The page's other panels, which go below the table and step aside while a phone shows one spool.
	children: ReactNode
}

export function Shelf(props: ShelfProps) {
	const [slots, spools, filaments, colourNames] = useSuspenseQueries({
		queries: [
			getPrinterSlotsQueryOptions(),
			getSpoolsQueryOptions(),
			getFilamentsQueryOptions(),
			getColourNamesQueryOptions(),
		],
	})
	const [text, setText] = useState("")
	const [includeEmpty, setIncludeEmpty] = useState(false)
	const [material, setMaterial] = useState<string | undefined>(undefined)
	const [inSlot, setInSlot] = useState(false)
	const words = useDebounced(text.trim(), searchDelayMs)
	const searching = words !== ""
	const found = useQuery({
		...getSpoolSearchQueryOptions(words),
		enabled: searching,
		placeholderData: keepPreviousData,
	})

	const shownSpools = searching ? (found.data ?? []) : spools.data
	const groups = groupShelf(shownSpools, filaments.data, slots.data, includeEmpty)
	const rows = filterShelf(groups, { material, inSlot })
	const asked = slots.data.filter((slot) => slot.assignment === "asked")
	const spoolsById = new Map(spools.data.map((spool) => [spool.id, spool]))
	const filamentsByKey = new Map(filaments.data.map((filament) => [filament.key, filament]))
	const settled = !searching || (found.data !== undefined && !found.isPlaceholderData)
	const selectedSpool =
		props.selectedId === undefined ? undefined : spoolsById.get(props.selectedId)
	const selected =
		selectedSpool === undefined
			? undefined
			: shelfSpoolOf(selectedSpool, filaments.data, slots.data)
	const filtered = material !== undefined || inSlot

	return (
		<ListDetail
			detailKey={selected?.spool.id}
			detail={
				selected && (
					<SpoolDetail
						key={selected.spool.id}
						item={selected}
						colourName={colourNames.data.filaments.get(selected.spool.filamentKey)}
						onClose={props.onClose}
					/>
				)
			}
			placeholder={
				<p className="text-sm text-muted-foreground">
					Pick a spool to see it here. Arrow keys move through the table.
				</p>
			}
			top={
				<>
					{asked.length > 0 && (
						<AskedSlots
							slots={asked}
							spoolsById={spoolsById}
							filamentsByKey={filamentsByKey}
							colourNames={colourNames.data}
						/>
					)}
					<h1 className="sr-only">Shelf</h1>
					<ShelfFilters
						text={text}
						material={material}
						inSlot={inSlot}
						includeEmpty={includeEmpty}
						groups={groups}
						onTextChange={setText}
						onMaterialChange={setMaterial}
						onInSlotChange={setInSlot}
						onIncludeEmptyChange={setIncludeEmpty}
					/>
				</>
			}
			list={
				rows.length === 0 && settled ? (
					<p className="text-sm text-muted-foreground">
						{searching && `No spool matches "${words}".`}
						{!searching && filtered && "No spool matches the filters."}
						{!searching && !filtered && "Every spool is empty."}
					</p>
				) : (
					<SpoolTable
						rows={rows}
						colourNames={colourNames.data}
						selectedId={selected?.spool.id}
						onSelect={props.onSelect}
						onClear={props.onClose}
					/>
				)
			}
		>
			{props.children}
		</ListDetail>
	)
}
