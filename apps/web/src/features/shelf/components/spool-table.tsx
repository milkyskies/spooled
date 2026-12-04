import {
	type DataColumn,
	DataTable,
	type SelectedBy,
} from "@/features/shared/components/data-table"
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

const columnsOf = (colourNames: ColourNames): ReadonlyArray<DataColumn<ShelfSpool>> => [
	{
		id: "colour",
		header: "",
		className: "w-10",
		cell: (item) => <Swatch item={item} className="size-6" />,
	},
	{
		id: "filament",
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
		id: "material",
		header: "Material",
		className: "w-24",
		sortValue: (item) => materialName(materialOf(item)),
		cell: (item) => <span className="block truncate">{materialName(materialOf(item))}</span>,
	},
	{
		id: "status",
		header: "Status",
		className: "hidden w-20 @3xl/table:table-cell",
		sortValue: (item) => statusOrder[item.spool.status],
		cell: (item) => statusWord(item.spool.status),
	},
	{
		id: "left",
		header: "Left",
		align: "end",
		className: "w-20",
		sortValue: (item) => item.spool.remainingGrams,
		cell: (item) => <GramsLeft item={item} />,
	},
	{
		id: "slot",
		header: "Slot",
		className: "w-14",
		sortValue: (item) => item.slot,
		cell: (item) => item.slot !== undefined && <SlotBadge slot={item.slot} />,
	},
	{
		id: "bought",
		header: "Bought",
		className: "w-20",
		sortValue: (item) => item.spool.purchasedOn,
		cell: (item) => formatDate(item.spool.purchasedOn),
	},
	{
		id: "price",
		header: "Price",
		align: "end",
		className: "hidden w-24 @3xl/table:table-cell",
		sortValue: (item) => item.spool.priceYen,
		cell: (item) => formatYen(item.spool.priceYen),
	},
	{
		id: "shop",
		header: "Shop",
		className: "hidden w-32 @4xl/table:table-cell",
		sortValue: (item) => item.spool.shop,
		cell: (item) => <span className="block truncate">{item.spool.shop}</span>,
	},
	{
		id: "dried",
		header: "Dried",
		className: "hidden w-20 @4xl/table:table-cell",
		sortValue: (item) => item.spool.lastDriedOn,
		cell: (item) => (item.spool.lastDriedOn ? formatDate(item.spool.lastDriedOn) : ""),
	},
]

interface SpoolItemProps {
	item: ShelfSpool
	colourNames: ColourNames
}

function SpoolItem(props: SpoolItemProps) {
	const { item } = props

	return (
		<>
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
		</>
	)
}

interface SpoolTableProps {
	rows: ReadonlyArray<ShelfSpool>
	colourNames: ColourNames
	selectedId: string | undefined
	onSelect: (id: string, selectedBy: SelectedBy) => void
	onClear: () => void
}

export function SpoolTable(props: SpoolTableProps) {
	return (
		<DataTable
			label="Spools"
			rows={props.rows}
			rowKey={(item) => item.spool.id}
			columns={columnsOf(props.colourNames)}
			item={(item) => <SpoolItem item={item} colourNames={props.colourNames} />}
			selectedKey={props.selectedId}
			onSelect={props.onSelect}
			onClear={props.onClear}
		/>
	)
}
