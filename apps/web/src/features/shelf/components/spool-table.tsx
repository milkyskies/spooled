import { DataTable, type TableColumn } from "@/features/shared/components/data-table"
import type { TableSort } from "@/features/shared/table-sort"
import { materialName, materialOf, type ShelfSpool } from "@/features/shelf/shelf-groups"
import { formatDate, formatYen } from "@/lib/format"
import { swatchBackground } from "@/lib/swatch-background"
import { cn } from "@/lib/utils"
import type { ColourNames } from "@/models/colour-names"
import { slotDisplayName } from "@/models/printer-slot"
import type { SpoolStatus } from "@/models/spool"

export const lowGrams = 150

const statusOrder: Record<SpoolStatus, number> = { open: 0, sealed: 1, empty: 2 }

export const statusWord = (status: SpoolStatus) => {
	switch (status) {
		case "open":
			return "Open"
		case "sealed":
			return "Sealed"
		case "empty":
			return "Empty"
		default: {
			const _exhaustive: never = status

			return _exhaustive
		}
	}
}

interface SwatchProps {
	item: ShelfSpool
	className?: string
}

export function Swatch(props: SwatchProps) {
	const filament = props.item.filament

	return (
		<span
			aria-hidden
			className={cn("block shrink-0 rounded-sm border border-foreground/20", props.className)}
			style={{ background: swatchBackground(filament?.colourHex, filament?.speckleColourHex) }}
		/>
	)
}

interface SlotBadgeProps {
	slot: string
}

export function SlotBadge(props: SlotBadgeProps) {
	return (
		<span className="inline-block rounded-sm bg-foreground px-1.5 py-0.5 text-xs font-medium text-background">
			{slotDisplayName(props.slot)}
		</span>
	)
}

interface GramsLeftProps {
	item: ShelfSpool
}

function GramsLeft(props: GramsLeftProps) {
	const spool = props.item.spool
	const fraction = spool.netGrams > 0 ? Math.min(1, spool.remainingGrams / spool.netGrams) : 0
	const low = spool.remainingGrams < lowGrams

	return (
		<span className="flex flex-col items-end gap-1">
			<span className={cn(low && "font-medium text-late")}>
				{Math.round(spool.remainingGrams).toLocaleString("en")} g
			</span>
			<span className="block h-[3px] w-14 bg-border">
				<span
					className={cn("block h-full", low ? "bg-late" : "bg-accent")}
					style={{ width: `${fraction * 100}%` }}
				/>
			</span>
		</span>
	)
}

const nameOf = (item: ShelfSpool) => item.filament?.name ?? item.spool.filamentKey

const subtitleOf = (item: ShelfSpool, colourNames: ColourNames) =>
	[item.filament?.brand ?? "Unknown filament", colourNames.filaments.get(item.spool.filamentKey)]
		.filter(Boolean)
		.join(", ")

const columnsOf = (colourNames: ColourNames): ReadonlyArray<TableColumn<ShelfSpool>> => [
	{
		key: "colour",
		header: "",
		className: "w-10",
		cell: (item) => <Swatch item={item} className="size-6" />,
	},
	{
		key: "filament",
		header: "Filament",
		sortValue: nameOf,
		cell: (item) => (
			<span className="flex min-w-0 flex-col">
				<span className="truncate font-medium">{nameOf(item)}</span>
				<span className="truncate text-xs text-muted-foreground">
					{subtitleOf(item, colourNames)}
					{item.spool.status !== "open" && `, ${statusWord(item.spool.status).toLowerCase()}`}
				</span>
			</span>
		),
	},
	{
		key: "material",
		header: "Material",
		className: "w-24",
		sortValue: (item) => materialName(materialOf(item)),
		cell: (item) => <span className="block truncate">{materialName(materialOf(item))}</span>,
	},
	{
		key: "status",
		header: "Status",
		className: "hidden w-20 @3xl/table:table-cell",
		sortValue: (item) => statusOrder[item.spool.status],
		cell: (item) => statusWord(item.spool.status),
	},
	{
		key: "left",
		header: "Left",
		align: "end",
		className: "w-20",
		sortValue: (item) => item.spool.remainingGrams,
		cell: (item) => <GramsLeft item={item} />,
	},
	{
		key: "slot",
		header: "Slot",
		className: "w-14",
		sortValue: (item) => item.slot,
		cell: (item) => item.slot !== undefined && <SlotBadge slot={item.slot} />,
	},
	{
		key: "bought",
		header: "Bought",
		className: "w-20",
		sortValue: (item) => item.spool.purchasedOn,
		cell: (item) => formatDate(item.spool.purchasedOn),
	},
	{
		key: "price",
		header: "Price",
		align: "end",
		className: "hidden w-24 @3xl/table:table-cell",
		sortValue: (item) => item.spool.priceYen,
		cell: (item) => formatYen(item.spool.priceYen),
	},
	{
		key: "shop",
		header: "Shop",
		className: "hidden w-32 @4xl/table:table-cell",
		sortValue: (item) => item.spool.shop,
		cell: (item) => <span className="block truncate">{item.spool.shop}</span>,
	},
	{
		key: "dried",
		header: "Dried",
		className: "hidden w-20 @4xl/table:table-cell",
		sortValue: (item) => item.spool.lastDriedOn,
		cell: (item) => (item.spool.lastDriedOn ? formatDate(item.spool.lastDriedOn) : ""),
	},
]

interface SpoolItemProps {
	item: ShelfSpool
	colourNames: ColourNames
	onOpen: () => void
}

function SpoolItem(props: SpoolItemProps) {
	const { item } = props

	return (
		<li>
			<button
				type="button"
				className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
				onClick={props.onOpen}
			>
				<Swatch item={item} className="size-10" />
				<span className="flex min-w-0 flex-1 flex-col">
					<span className="truncate text-sm font-medium">{nameOf(item)}</span>
					<span className="truncate text-xs text-muted-foreground">
						{materialName(materialOf(item))}, {subtitleOf(item, props.colourNames)}
						{item.spool.status !== "open" && `, ${statusWord(item.spool.status).toLowerCase()}`}
					</span>
				</span>
				{item.slot !== undefined && <SlotBadge slot={item.slot} />}
				<span className="w-16 shrink-0 text-right text-sm tabular-nums">
					<GramsLeft item={item} />
				</span>
			</button>
		</li>
	)
}

interface SpoolListProps {
	rows: ReadonlyArray<ShelfSpool>
	colourNames: ColourNames
	onOpen: (id: string) => void
}

export function SpoolList(props: SpoolListProps) {
	return (
		<ul aria-label="Spools" className="divide-y border-y">
			{props.rows.map((item) => (
				<SpoolItem
					key={item.spool.id}
					item={item}
					colourNames={props.colourNames}
					onOpen={() => props.onOpen(item.spool.id)}
				/>
			))}
		</ul>
	)
}

interface SpoolTableProps {
	rows: ReadonlyArray<ShelfSpool>
	colourNames: ColourNames
	selectedId: string | undefined
	sort: TableSort | undefined
	empty: string
	onSelect: (id: string) => void
	onOpen: (id: string) => void
	onSortChange: (sort: TableSort) => void
}

export function SpoolTable(props: SpoolTableProps) {
	return (
		<DataTable
			label="Spools"
			columns={columnsOf(props.colourNames)}
			rows={props.rows}
			rowId={(item) => item.spool.id}
			selectedId={props.selectedId}
			sort={props.sort}
			empty={props.empty}
			onSelect={props.onSelect}
			onOpen={props.onOpen}
			onSortChange={props.onSortChange}
		/>
	)
}
