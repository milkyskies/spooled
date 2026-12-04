import { useSuspenseQueries } from "@tanstack/react-query"
import { format, isSameYear } from "date-fns"
import { Search } from "lucide-react"
import { DesignPanel } from "@/features/designs/components/design-detail"
import { DesignTag } from "@/features/designs/components/design-tag"
import {
	designEstimate,
	type FilamentName,
	priceWording,
	spentWording,
} from "@/features/designs/cost-wording"
import { lifecycle, statusLabels } from "@/features/designs/design-groups"
import {
	type DesignRow,
	designRows,
	estimateYen,
	filterRows,
	priceYen,
	statusRank,
	stockCount,
} from "@/features/designs/design-rows"
import {
	type DesignsSearch,
	type DesignsSearchChange,
	searchOfSort,
	tableSortOf,
} from "@/features/designs/designs-search"
import { useFilamentName } from "@/features/designs/use-filament-name"
import { DataTable, type TableColumn } from "@/features/shared/components/data-table"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { PlatePicture } from "@/features/shared/components/plate-picture"
import { Checkbox } from "@/features/shared/ui/checkbox"
import { Input } from "@/features/shared/ui/input"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"
import { useListBesideDetail } from "@/features/shared/use-media-query"
import { cn } from "@/lib/utils"
import { getAllDesignCostsQueryOptions } from "@/services/api/design/get-all-design-costs-query-options"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"
import { getPlatesQueryOptions } from "@/services/api/plate/get-plates-query-options"
import { getPrintJobsQueryOptions } from "@/services/api/print-job/get-print-jobs-query-options"

interface DesignsListProps {
	search: DesignsSearch
	onSearchChange: (change: DesignsSearchChange) => void
	onOpen: (slug: string) => void
}

interface FiltersProps {
	search: DesignsSearch
	onSearchChange: (change: DesignsSearchChange) => void
}

const currentStatus = "current"

const printedWording = (moment: Date, now: Date) =>
	isSameYear(moment, now) ? format(moment, "d MMM") : format(moment, "d MMM yyyy")

const muted = (text: string) => <span className="text-muted-foreground">{text}</span>

const designColumns = (
	filamentName: FilamentName,
	now: Date,
): ReadonlyArray<TableColumn<DesignRow>> => [
	{
		key: "picture",
		header: "Plate",
		className: "w-14",
		cell: (row) => <PlatePicture plateId={row.picturePlateId} name={row.design.name} size="row" />,
	},
	{
		key: "name",
		header: "Name",
		sortValue: (row) => row.design.name.toLowerCase(),
		cell: (row) => (
			<div className="min-w-0">
				<p className="truncate font-medium">{row.design.name}</p>
				{row.design.firstOpenTask !== undefined && (
					<p className="truncate text-xs opacity-75">{row.design.firstOpenTask}</p>
				)}
			</div>
		),
	},
	{
		key: "status",
		header: "Status",
		sortValue: (row) => statusRank(row.design),
		className: "w-22",
		cell: (row) => (
			<span className={cn(row.design.status === "retired" && "text-muted-foreground")}>
				{statusLabels[row.design.status]}
			</span>
		),
	},
	{
		key: "plates",
		header: "Plates",
		align: "end",
		firstDirection: "desc",
		sortValue: (row) => row.plateCount,
		className: "w-16",
		cell: (row) => (row.plateCount === 0 ? muted("0") : row.plateCount),
	},
	{
		key: "printed",
		header: "Last printed",
		align: "end",
		firstDirection: "desc",
		sortValue: (row) => row.lastPrintedAt?.getTime(),
		className: "w-26",
		cell: (row) =>
			row.lastPrintedAt === undefined ? muted("Never") : printedWording(row.lastPrintedAt, now),
	},
	{
		key: "tasks",
		header: "Tasks",
		align: "end",
		firstDirection: "desc",
		sortValue: (row) => row.design.openTaskCount,
		className: "w-16",
		cell: (row) => (row.design.openTaskCount === 0 ? muted("0") : row.design.openTaskCount),
	},
	{
		key: "estimate",
		header: "Estimate",
		align: "end",
		sortValue: (row) => estimateYen(row.costs),
		className: "hidden w-32 @[50rem]/table:table-cell",
		cell: (row) => {
			const wording = row.costs && designEstimate(row.costs, filamentName).value

			return estimateYen(row.costs) === undefined ? muted(wording ?? "Unknown") : wording
		},
	},
	{
		key: "spent",
		header: "Spent",
		align: "end",
		firstDirection: "desc",
		sortValue: (row) => row.costs?.spentYen,
		className: "hidden w-32 @[50rem]/table:table-cell",
		cell: (row) => {
			if (!row.costs) return muted("Unknown")

			const wording = spentWording(row.costs).value

			return row.costs.spentYen === undefined ? muted(wording) : wording
		},
	},
	{
		key: "price",
		header: "Price",
		align: "end",
		sortValue: (row) => priceYen(row.costs),
		className: "hidden w-28 @[62rem]/table:table-cell",
		cell: (row) =>
			row.costs && row.costs.activeProducts.length > 0
				? priceWording(row.costs.activeProducts)
				: muted("No product"),
	},
	{
		key: "stock",
		header: "Stock",
		align: "end",
		firstDirection: "desc",
		sortValue: (row) => stockCount(row.costs),
		className: "hidden w-18 @[62rem]/table:table-cell",
		cell: (row) => stockCount(row.costs) ?? muted("–"),
	},
]

function Filters(props: FiltersProps) {
	const chooseStatus = (value: string) =>
		props.onSearchChange({
			status: value === "all" ? "all" : lifecycle.find((status) => status === value),
		})

	return (
		<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
			<div className="relative min-w-48 flex-1 sm:max-w-80">
				<Search
					aria-hidden
					className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
				/>
				<Input
					type="search"
					aria-label="Find a design"
					placeholder="Find a design"
					value={props.search.find ?? ""}
					className="pl-8 lg:h-9"
					onChange={(event) => props.onSearchChange({ find: event.target.value })}
				/>
			</div>
			<NativeSelect
				aria-label="Status"
				value={props.search.status ?? currentStatus}
				className="[&_select]:lg:h-9"
				onChange={(event) => chooseStatus(event.target.value)}
			>
				<NativeSelectOption value={currentStatus}>Not retired</NativeSelectOption>
				<NativeSelectOption value="all">Every status</NativeSelectOption>
				{lifecycle.map((status) => (
					<NativeSelectOption key={status} value={status}>
						{statusLabels[status]}
					</NativeSelectOption>
				))}
			</NativeSelect>
			{/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI renders the checkbox input inside this label. */}
			<label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm lg:min-h-9">
				<Checkbox
					checked={props.search.openTasks === true}
					onCheckedChange={(checked) => props.onSearchChange({ openTasks: checked || undefined })}
				/>
				Open tasks only
			</label>
		</div>
	)
}

const emptyWording = (designCount: number) =>
	designCount === 0
		? "No designs recorded yet. Claude adds them through MCP."
		: "No design matches these filters."

export function DesignsList(props: DesignsListProps) {
	const [designs, costs, plates, prints] = useSuspenseQueries({
		queries: [
			getDesignsQueryOptions(),
			getAllDesignCostsQueryOptions(),
			getPlatesQueryOptions(),
			getPrintJobsQueryOptions(),
		],
	})
	const filamentName = useFilamentName()
	const besideDetail = useListBesideDetail()

	const rows = filterRows(
		designRows(designs.data, costs.data, plates.data, prints.data),
		props.search,
	)
	const selected = besideDetail ? props.search.design : undefined

	const header = (
		<header className="flex flex-col gap-3">
			<div className="flex items-baseline justify-between gap-3 border-b pb-1">
				<h1 className="type-heading">Designs</h1>
				<p className="text-xs text-muted-foreground">
					{rows.length === designs.data.length
						? designs.data.length
						: `${rows.length} of ${designs.data.length}`}
				</p>
			</div>
			<Filters search={props.search} onSearchChange={props.onSearchChange} />
		</header>
	)

	if (!besideDetail) {
		return (
			<div className="flex flex-col gap-4">
				{header}
				{rows.length === 0 ? (
					<p className="text-sm text-muted-foreground">{emptyWording(designs.data.length)}</p>
				) : (
					<ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-4">
						{rows.map((row) => (
							<DesignTag
								key={row.design.slug}
								design={row.design}
								costs={row.costs}
								filamentName={filamentName}
							/>
						))}
					</ul>
				)}
			</div>
		)
	}

	return (
		<div
			className={cn(
				"grid items-start gap-6",
				selected !== undefined && "grid-cols-[minmax(0,1fr)_clamp(20rem,34%,32rem)]",
			)}
		>
			<div className="flex min-w-0 flex-col gap-3">
				{header}
				<DataTable
					label="Designs"
					columns={designColumns(filamentName, new Date())}
					rows={rows}
					rowId={(row) => row.design.slug}
					selectedId={selected}
					sort={tableSortOf(props.search)}
					empty={emptyWording(designs.data.length)}
					onSelect={(slug) => props.onSearchChange({ design: slug })}
					onOpen={props.onOpen}
					onSortChange={(sort) => props.onSearchChange(searchOfSort(sort))}
				/>
				<p className="text-xs text-muted-foreground">
					Up and down choose a design, Enter opens its full page.
				</p>
			</div>
			{selected !== undefined && (
				<PanelBoundary>
					<DesignPanel
						key={selected}
						slug={selected}
						onRenamed={(newSlug) => props.onSearchChange({ design: newSlug })}
						onClose={() => props.onSearchChange({ design: undefined })}
					/>
				</PanelBoundary>
			)}
		</div>
	)
}
