import { Link, useNavigate } from "@tanstack/react-router"
import { ChevronRight, Search } from "lucide-react"
import { listingStatusLabels, platformLabels } from "@/features/designs/cost-wording"
import { ProductPanel } from "@/features/products/components/product-detail"
import {
	belowTarget,
	costEach,
	filterRows,
	lowestPrice,
	type ProductRow,
	shownListings,
} from "@/features/products/product-rows"
import {
	hasFilter,
	type ProductsSearch,
	type ProductsSearchChange,
	searchOfSort,
	shopKeys,
	tableSortOf,
} from "@/features/products/products-search"
import { useProductRows } from "@/features/products/use-product-rows"
import { DataTable, type TableColumn } from "@/features/shared/components/data-table"
import { EmptyDetailPanel } from "@/features/shared/components/detail-panel"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { Button } from "@/features/shared/ui/button"
import { Input } from "@/features/shared/ui/input"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"
import { useListBesideDetail } from "@/features/shared/use-media-query"
import { formatYen } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { ListingPlatform } from "@/models/design-costs"

interface ProductTableProps {
	search: ProductsSearch
	onSearch: (change: ProductsSearchChange) => void
}

interface RowProps {
	row: ProductRow
}

interface FiltersProps {
	shops: ReadonlyArray<ListingPlatform>
	search: ProductsSearch
	onSearch: (change: ProductsSearchChange) => void
}

const clearedFilters: ProductsSearchChange = { status: undefined, shop: undefined, find: undefined }

const muted = (text: string) => <span className="text-muted-foreground">{text}</span>

function NameCell(props: RowProps) {
	const { product } = props.row

	return (
		<span className="block min-w-0">
			<span className="line-clamp-2 font-medium wrap-break-word">{product.title}</span>
			<span className="block truncate text-xs opacity-75">
				{product.sku}
				<span className="@[48rem]/table:hidden">
					{props.row.design && ` · ${props.row.design.name}`}
				</span>
			</span>
		</span>
	)
}

function StockCell(props: RowProps) {
	const { row } = props
	const target = row.product.stockTarget

	return (
		<span className={cn("whitespace-nowrap", belowTarget(row) && "font-medium text-late")}>
			{row.stock ?? 0}
			{target !== undefined && <span className="text-xs opacity-75"> / {target}</span>}
		</span>
	)
}

function CostCell(props: RowProps) {
	const each = costEach(props.row.costs)

	if (each === undefined) return muted("Unknown")

	return (
		<span className="whitespace-nowrap">
			{formatYen(each.yen)}
			{each.estimated && <span className="text-xs opacity-75"> est.</span>}
		</span>
	)
}

function ShopsCell(props: RowProps) {
	const listings = shownListings(props.row.costs).filter((listing) => listing.status !== "ended")

	if (listings.length === 0) return muted("Not listed")

	return (
		<ul className="flex flex-col">
			{listings.map((listing) => (
				<li
					key={listing.listingId}
					className="grid grid-cols-[minmax(0,1fr)_auto_4.5rem] items-baseline gap-x-2"
				>
					<span className="truncate">
						{platformLabels[listing.platformKey]}
						{listing.status !== "live" && (
							<span className="text-xs opacity-75"> {listingStatusLabels[listing.status]}</span>
						)}
					</span>
					<span className="text-right tabular-nums">{formatYen(listing.priceYen)}</span>
					<span
						className={cn(
							"text-right tabular-nums",
							listing.leftYen === undefined && "opacity-75",
							listing.leftYen !== undefined && listing.leftYen < 0 && "text-late",
						)}
					>
						{listing.leftYen === undefined ? "?" : formatYen(listing.leftYen)}
					</span>
				</li>
			))}
		</ul>
	)
}

function PhoneItem(props: RowProps) {
	const { row } = props
	const price = lowestPrice(row.costs)

	return (
		<Link
			to="/products/$id"
			params={{ id: row.product.id }}
			className="flex min-h-16 items-center gap-3 px-1 py-2 hover:bg-muted"
		>
			<span className="min-w-0 flex-1">
				<span className="block font-medium wrap-break-word">{row.product.title}</span>
				<span className="block truncate text-xs text-muted-foreground">
					{row.product.sku}
					{row.design && ` · ${row.design.name}`}
				</span>
				<span className="flex flex-wrap items-baseline gap-x-3 text-sm">
					<span>
						<StockCell row={row} /> in stock
					</span>
					<CostCell row={row} />
					<span className="tabular-nums">
						{price === undefined
							? muted("Not listed")
							: price.live
								? `from ${formatYen(price.yen)}`
								: `${formatYen(price.yen)}, not live`}
					</span>
				</span>
			</span>
			<ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
		</Link>
	)
}

function Filters(props: FiltersProps) {
	return (
		<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
			<div className="relative min-w-48 flex-1 sm:max-w-80">
				<Search
					aria-hidden
					className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
				/>
				<Input
					type="search"
					aria-label="Find a product"
					placeholder="Find a product"
					value={props.search.find ?? ""}
					className="pl-8 lg:h-9"
					onChange={(event) => props.onSearch({ find: event.target.value })}
				/>
			</div>
			<NativeSelect
				aria-label="Status"
				value={props.search.status ?? "active"}
				className="[&_select]:lg:h-9"
				onChange={(event) => {
					const value = event.target.value

					props.onSearch({
						status: value === "retired" || value === "all" ? value : undefined,
					})
				}}
			>
				<NativeSelectOption value="active">Active</NativeSelectOption>
				<NativeSelectOption value="retired">Retired</NativeSelectOption>
				<NativeSelectOption value="all">Every status</NativeSelectOption>
			</NativeSelect>
			<NativeSelect
				aria-label="Shop"
				value={props.search.shop ?? ""}
				className="[&_select]:lg:h-9"
				onChange={(event) =>
					props.onSearch({ shop: shopKeys.find((shop) => shop === event.target.value) })
				}
			>
				<NativeSelectOption value="">Every shop</NativeSelectOption>
				{props.shops.map((shop) => (
					<NativeSelectOption key={shop} value={shop}>
						{platformLabels[shop]}
					</NativeSelectOption>
				))}
			</NativeSelect>
			{hasFilter(props.search) && (
				<Button variant="ghost" size="sm" onClick={() => props.onSearch(clearedFilters)}>
					Clear filters
				</Button>
			)}
		</div>
	)
}

const columns: ReadonlyArray<TableColumn<ProductRow>> = [
	{
		key: "name",
		header: "Product",
		sortValue: (row) => row.product.title.toLowerCase(),
		cell: (row) => <NameCell row={row} />,
	},
	{
		key: "design",
		header: "Design",
		className: "hidden w-40 @[48rem]/table:table-cell",
		sortValue: (row) => row.design?.name.toLowerCase(),
		cell: (row) =>
			row.design ? <span className="block truncate">{row.design.name}</span> : muted("Unknown"),
	},
	{
		key: "status",
		header: "Status",
		className: "hidden w-20 @[56rem]/table:table-cell",
		sortValue: (row) => row.product.status,
		cell: (row) => (row.product.status === "retired" ? muted("Retired") : "Active"),
	},
	{
		key: "stock",
		header: "Stock",
		align: "end",
		firstDirection: "desc",
		className: "w-18",
		sortValue: (row) => row.stock ?? 0,
		cell: (row) => <StockCell row={row} />,
	},
	{
		key: "cost",
		header: "Cost each",
		align: "end",
		className: "w-24",
		sortValue: (row) => costEach(row.costs)?.yen,
		cell: (row) => <CostCell row={row} />,
	},
	{
		key: "shops",
		header: "Shop · price · left",
		className: "w-60",
		cell: (row) => <ShopsCell row={row} />,
	},
]

export function ProductTable(props: ProductTableProps) {
	const { search } = props
	const allRows = useProductRows()
	const besideDetail = useListBesideDetail()
	const navigate = useNavigate()

	const rows = filterRows(allRows, search)
	const shops = shopKeys.filter((shop) =>
		allRows.some((row) => row.costs?.listings.some((listing) => listing.platformKey === shop)),
	)
	const selected = besideDetail ? search.product : undefined
	const open = (id: string) => void navigate({ to: "/products/$id", params: { id } })

	return (
		<div
			className={cn(
				"grid items-start gap-6",
				besideDetail && "grid-cols-[minmax(0,1fr)_clamp(20rem,36%,34rem)]",
			)}
		>
			<section aria-label="Products" className="flex min-w-0 flex-col gap-3">
				<header className="flex flex-col gap-3">
					<div className="flex items-baseline justify-between gap-3 border-b pb-1">
						<h1 className="type-heading">Products</h1>
						<p className="text-xs text-muted-foreground">
							{rows.length === allRows.length
								? allRows.length
								: `${rows.length} of ${allRows.length}`}
						</p>
					</div>
					<Filters shops={shops} search={search} onSearch={props.onSearch} />
				</header>
				<DataTable
					label="Products"
					rows={rows}
					columns={columns}
					rowId={(row) => row.product.id}
					selectedId={selected}
					sort={tableSortOf(search)}
					onSortChange={(sort) => props.onSearch(searchOfSort(sort))}
					onSelect={(id) => props.onSearch({ product: id })}
					onOpen={open}
					openOnClick={!besideDetail}
					item={(row) => <PhoneItem row={row} />}
					empty={
						allRows.length === 0 ? (
							"No products yet. A design's page adds one with Add product."
						) : (
							<div className="flex flex-col items-start gap-2">
								<p>No product matches these filters.</p>
								<Button variant="outline" size="sm" onClick={() => props.onSearch(clearedFilters)}>
									Clear filters
								</Button>
							</div>
						)
					}
				/>
				{besideDetail && (
					<p className="text-xs text-muted-foreground">
						Up and down choose a product, Enter opens its full page. Left is per sale, before
						shipping.
					</p>
				)}
			</section>
			{besideDetail && selected === undefined && (
				<EmptyDetailPanel>
					Choose a product to see its stock, its listings and how each price breaks down.
				</EmptyDetailPanel>
			)}
			{besideDetail && selected !== undefined && (
				<PanelBoundary key={selected}>
					<ProductPanel id={selected} onClose={() => props.onSearch({ product: undefined })} />
				</PanelBoundary>
			)}
		</div>
	)
}
