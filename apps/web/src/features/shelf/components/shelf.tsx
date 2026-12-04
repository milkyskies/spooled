import { keepPreviousData, useQuery, useSuspenseQueries } from "@tanstack/react-query"
import { type ReactNode, useState } from "react"
import type { TableSort } from "@/features/shared/table-sort"
import { useListBesideDetail } from "@/features/shared/use-media-query"
import { AskedSlots } from "@/features/shelf/components/asked-slots"
import { ShelfFilters } from "@/features/shelf/components/shelf-filters"
import { SpoolPanel, SpoolView } from "@/features/shelf/components/spool-detail"
import { SpoolList, SpoolTable } from "@/features/shelf/components/spool-table"
import { filterShelf, groupShelf, shelfSpoolOf } from "@/features/shelf/shelf-groups"
import { useDebounced } from "@/lib/use-debounced"
import { cn } from "@/lib/utils"
import { getFilamentsQueryOptions } from "@/services/api/filament/get-filaments-query-options"
import { getPrinterSlotsQueryOptions } from "@/services/api/printer-slot/get-printer-slots-query-options"
import { getColourNamesQueryOptions } from "@/services/api/spool/get-colour-names-query-options"
import { getSpoolSearchQueryOptions } from "@/services/api/spool/get-spool-search-query-options"
import { getSpoolsQueryOptions } from "@/services/api/spool/get-spools-query-options"

const searchDelayMs = 250

interface ShelfProps {
	selectedId: string | undefined
	// Choosing a row on a desktop, which replaces the address so the arrow keys leave no trail of history.
	onSelect: (id: string) => void
	// Opening a spool as a view of its own on a phone, which the back button closes.
	onShow: (id: string) => void
	onOpen: (id: string) => void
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
	const besideDetail = useListBesideDetail()
	const [text, setText] = useState("")
	const [includeEmpty, setIncludeEmpty] = useState(false)
	const [material, setMaterial] = useState<string | undefined>(undefined)
	const [inSlot, setInSlot] = useState(false)
	const [sort, setSort] = useState<TableSort | undefined>(undefined)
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
	const colourName = selected && colourNames.data.filaments.get(selected.spool.filamentKey)

	const emptyText = (() => {
		if (searching) return `No spool matches "${words}".`
		if (material !== undefined || inSlot) return "No spool matches the filters."

		return "Every spool is empty."
	})()

	if (!besideDetail && selected) {
		return (
			<SpoolView
				key={selected.spool.id}
				item={selected}
				colourName={colourName}
				onClose={props.onClose}
			/>
		)
	}

	const header = (
		<header className="flex flex-col gap-3">
			<div className="flex items-baseline justify-between gap-3 border-b pb-1">
				<h1 className="type-heading">Shelf</h1>
				<p className="text-xs text-muted-foreground">
					{rows.length === spools.data.length
						? spools.data.length
						: `${rows.length} of ${spools.data.length}`}
				</p>
			</div>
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
		</header>
	)

	const list = (() => {
		if (besideDetail) {
			return (
				<>
					<SpoolTable
						rows={rows}
						colourNames={colourNames.data}
						selectedId={selected?.spool.id}
						sort={sort}
						empty={settled ? emptyText : ""}
						onSelect={props.onSelect}
						onOpen={props.onOpen}
						onSortChange={setSort}
					/>
					<p className="text-xs text-muted-foreground">
						Up and down choose a spool, Enter opens its full page.
					</p>
				</>
			)
		}

		if (rows.length === 0) {
			return settled && <p className="text-sm text-muted-foreground">{emptyText}</p>
		}

		return <SpoolList rows={rows} colourNames={colourNames.data} onOpen={props.onShow} />
	})()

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
			<div
				className={cn(
					"grid items-start gap-6",
					besideDetail && selected && "grid-cols-[minmax(0,1fr)_clamp(20rem,34%,32rem)]",
				)}
			>
				<div className="flex min-w-0 flex-col gap-3">
					{header}
					{list}
				</div>
				{besideDetail && selected && (
					<SpoolPanel
						key={selected.spool.id}
						item={selected}
						colourName={colourName}
						onClose={props.onClose}
					/>
				)}
			</div>
			{props.children}
		</div>
	)
}
