import { DataTable, type TableColumn } from "@/features/shared/components/data-table"
import type { TableSort } from "@/features/shared/table-sort"
import { SupplyLevelChoice } from "@/features/workshop/components/supply-level-choice"
import { kindLabels, type ToolRow, toolKinds } from "@/features/workshop/tool-rows"
import { cn } from "@/lib/utils"
import type { SupplyLevel, WorkshopItem } from "@/models/workshop-item"

const levelOrder: Record<SupplyLevel, number> = { out: 0, low: 1, have: 2 }

const subtitleOf = (row: ToolRow) =>
	[row.facts, ...row.notes].filter((part) => part !== undefined).join(" · ")

function NameCell(props: { row: ToolRow }) {
	const subtitle = subtitleOf(props.row)

	return (
		<span className={cn("flex min-w-0 flex-col", props.row.retired && "text-muted-foreground")}>
			<span className="truncate font-medium">{props.row.name}</span>
			{subtitle && <span className="truncate text-xs opacity-70">{subtitle}</span>}
		</span>
	)
}

const columnsOf = (onFailed: (item: WorkshopItem) => void): ReadonlyArray<TableColumn<ToolRow>> => [
	{
		key: "name",
		header: "Name",
		sortValue: (row) => row.name.toLowerCase(),
		cell: (row) => <NameCell row={row} />,
	},
	{
		key: "kind",
		header: "Kind",
		className: "hidden w-28 @2xl/table:table-cell",
		sortValue: (row) => toolKinds.indexOf(row.kind),
		cell: (row) => <span className="block truncate">{kindLabels[row.kind]}</span>,
	},
	{
		key: "place",
		header: "Where",
		className: "hidden w-56 @3xl/table:table-cell",
		sortValue: (row) => row.place,
		cell: (row) => <span className="block truncate">{row.place}</span>,
	},
	{
		key: "level",
		header: "Level",
		className: "w-52",
		sortValue: (row) =>
			row.source === "item" && row.item.level !== undefined
				? levelOrder[row.item.level]
				: undefined,
		cell: (row) =>
			row.source === "item" &&
			row.item.kind === "supply" && (
				<SupplyLevelChoice item={row.item} className="-my-1" onFailed={onFailed} />
			),
	},
]

interface ToolItemProps {
	row: ToolRow
	onOpen: () => void
	onFailed: (item: WorkshopItem) => void
}

function ToolItem(props: ToolItemProps) {
	const { row } = props

	return (
		<div className="flex flex-col gap-1 py-2">
			<button
				type="button"
				className="flex min-h-11 w-full flex-col items-start text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
				onClick={props.onOpen}
			>
				<span className="flex w-full items-baseline justify-between gap-3">
					<span
						className={cn(
							"min-w-0 text-sm font-medium wrap-anywhere",
							row.retired && "text-muted-foreground",
						)}
					>
						{row.name}
					</span>
					<span className="shrink-0 text-xs text-muted-foreground">{kindLabels[row.kind]}</span>
				</span>
				{row.place && <span className="text-xs wrap-anywhere">{row.place}</span>}
				{subtitleOf(row) && (
					<span className="text-xs wrap-anywhere text-muted-foreground">{subtitleOf(row)}</span>
				)}
			</button>
			{row.source === "item" && row.item.kind === "supply" && (
				<SupplyLevelChoice item={row.item} onFailed={props.onFailed} />
			)}
		</div>
	)
}

interface ToolTableProps {
	rows: ReadonlyArray<ToolRow>
	selectedId: string | undefined
	sort: TableSort | undefined
	empty: string
	onSelect: (id: string) => void
	onShow: (id: string) => void
	onSortChange: (sort: TableSort) => void
	onFailed: (item: WorkshopItem) => void
}

export function ToolTable(props: ToolTableProps) {
	return (
		<DataTable
			label="Workshop"
			columns={columnsOf(props.onFailed)}
			rows={props.rows}
			rowId={(row) => row.id}
			selectedId={props.selectedId}
			sort={props.sort}
			empty={props.empty}
			item={(row) => (
				<ToolItem row={row} onOpen={() => props.onShow(row.id)} onFailed={props.onFailed} />
			)}
			onSelect={props.onSelect}
			onOpen={props.onSelect}
			onSortChange={props.onSortChange}
		/>
	)
}
