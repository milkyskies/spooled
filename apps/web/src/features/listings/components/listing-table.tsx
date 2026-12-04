import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { ChevronRight } from "lucide-react"
import { ListingDetail } from "@/features/listings/components/listing-detail"
import { ListingThumb } from "@/features/listings/components/listing-thumb"
import { groupByProduct } from "@/features/listings/listing-groups"
import {
	blockingCount,
	imagesWording,
	outOfDateWording,
	statusLabels,
} from "@/features/listings/listing-wording"
import {
	hasFilter,
	type ListingsSearch,
	type ListingsSearchChange,
	searchOfSort,
	tableSortOf,
} from "@/features/listings/listings-search"
import { DataTable, type TableColumn } from "@/features/shared/components/data-table"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { compareText } from "@/features/shared/table-sort"
import { Button } from "@/features/shared/ui/button"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"
import { useMediaQuery } from "@/features/shared/use-media-query"
import { formatDateOf, formatYen, japanClock } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Listing, ListingStatus } from "@/models/listing"
import { getListingsQueryOptions } from "@/services/api/listing/get-listings-query-options"
import { getStockQueryOptions } from "@/services/api/stock/get-stock-query-options"

interface ListingTableProps {
	search: ListingsSearch
	onSearch: (change: ListingsSearchChange) => void
}

interface ListingProps {
	listing: Listing
}

interface StockProps {
	quantity: number | undefined
}

interface FiltersProps {
	shops: ReadonlyArray<string>
	search: ListingsSearch
	onSearch: (change: ListingsSearchChange) => void
}

interface SidePanelProps {
	selected: string | undefined
}

const statuses: ReadonlyArray<ListingStatus> = ["live", "draft", "paused", "ended"]

// The panel needs the width of a phone for its editors, and takes more as the screen grows.
const splitQuery = "(min-width: 80rem)"

const titleOf = (listing: Listing) => listing.filled.title ?? listing.title

const productLine = (listing: Listing) =>
	listing.productVariant === undefined
		? listing.productName
		: `${listing.productName} ${listing.productVariant}`

const issuesOf = (listing: Listing) => {
	const blocking = blockingCount(listing)

	return [
		blocking === 1 ? "1 thing to fix" : blocking > 1 ? `${blocking} things to fix` : undefined,
		listing.outOfDateFields.length > 0
			? `the shop shows an older ${outOfDateWording(listing)}`
			: undefined,
	].filter((issue) => issue !== undefined)
}

function NoListings() {
	return (
		<div className="tile flex min-h-44 flex-col items-center justify-center gap-2 px-4 py-6 text-center">
			<p className="type-title">No listings yet</p>
			<p className="max-w-prose text-sm text-balance text-muted-foreground">
				Claude adds a listing for a product and a shop through MCP. Its texts and images then stand
				here, ready to copy into the shop's form.
			</p>
		</div>
	)
}

function Status(props: ListingProps) {
	return (
		<span
			className={cn(
				"text-xs",
				props.listing.status === "live" ? "font-medium text-live" : "text-muted-foreground",
			)}
		>
			{statusLabels[props.listing.status]}
		</span>
	)
}

function Issues(props: ListingProps) {
	const issues = issuesOf(props.listing)

	if (issues.length === 0) return null

	return <span className="block text-xs font-medium text-late">{issues.join(" · ")}</span>
}

function TitleCell(props: ListingProps) {
	const title = titleOf(props.listing)

	return (
		<span lang="ja" className="block min-w-0 [line-break:strict] wrap-anywhere">
			{title === undefined ? (
				<span className="block truncate text-muted-foreground italic">No title yet</span>
			) : (
				<span className="block truncate font-medium">{title}</span>
			)}
			<span className="block truncate text-xs text-muted-foreground">
				{productLine(props.listing)}
			</span>
			<Issues listing={props.listing} />
		</span>
	)
}

function Stock(props: StockProps) {
	if (props.quantity === undefined) return <span className="text-muted-foreground">–</span>

	return (
		<span className={cn(props.quantity <= 0 && "font-medium text-late")}>{props.quantity}</span>
	)
}

function PhoneItem(props: ListingProps & StockProps) {
	const { listing } = props
	const title = titleOf(listing)

	return (
		<Link
			to="/listings/$id"
			params={{ id: listing.id }}
			className="flex min-h-16 items-center gap-3 px-1 py-2 hover:bg-muted"
		>
			<ListingThumb listing={listing} className="size-12" />
			<span lang="ja" className="min-w-0 flex-1 [line-break:strict] wrap-anywhere">
				<span
					className={cn(
						"line-clamp-2",
						title === undefined ? "text-muted-foreground italic" : "font-medium",
					)}
				>
					{title ?? "No title yet"}
				</span>
				<span className="block truncate text-xs text-muted-foreground">{productLine(listing)}</span>
				<span className="flex flex-wrap items-baseline gap-x-2 text-sm">
					<span className="font-medium">{listing.shopName}</span>
					<Status listing={listing} />
					<span className="tabular-nums">{formatYen(listing.priceYen)}</span>
					<span className="text-xs text-muted-foreground">
						{props.quantity === undefined ? "No stock count" : `${props.quantity} in stock`}
					</span>
				</span>
				<span className="block text-xs text-muted-foreground">{imagesWording(listing)}</span>
				<Issues listing={listing} />
			</span>
			<ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
		</Link>
	)
}

function Filters(props: FiltersProps) {
	return (
		<div className="flex flex-wrap items-center gap-2">
			<NativeSelect
				aria-label="Shop"
				size="sm"
				value={props.search.shop ?? ""}
				onChange={(event) => props.onSearch({ shop: event.target.value || undefined })}
			>
				<NativeSelectOption value="">Every shop</NativeSelectOption>
				{props.shops.map((shop) => (
					<NativeSelectOption key={shop} value={shop}>
						{shop}
					</NativeSelectOption>
				))}
			</NativeSelect>
			<NativeSelect
				aria-label="Status"
				size="sm"
				value={props.search.status ?? ""}
				onChange={(event) =>
					props.onSearch({
						status: statuses.find((status) => status === event.target.value),
					})
				}
			>
				<NativeSelectOption value="">Every status</NativeSelectOption>
				{statuses.map((status) => (
					<NativeSelectOption key={status} value={status}>
						{statusLabels[status]}
					</NativeSelectOption>
				))}
			</NativeSelect>
			{hasFilter(props.search) && (
				<Button
					variant="ghost"
					size="sm"
					onClick={() => props.onSearch({ shop: undefined, status: undefined })}
				>
					Clear filters
				</Button>
			)}
		</div>
	)
}

function SidePanel(props: SidePanelProps) {
	return (
		<aside
			aria-label="Chosen listing"
			className="sticky top-0 -mt-6 h-dvh overflow-y-auto overscroll-contain border-l py-6 pl-6"
		>
			{props.selected === undefined ? (
				<div className="flex min-h-60 flex-col items-center justify-center gap-1 rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
					<p className="font-medium text-foreground">Choose a listing</p>
					<p className="text-balance">
						Its texts, images and competitors open here, ready to copy and edit. Up and down move
						between rows.
					</p>
				</div>
			) : (
				<PanelBoundary key={props.selected}>
					<ListingDetail id={props.selected} place="panel" />
				</PanelBoundary>
			)}
		</aside>
	)
}

export function ListingTable(props: ListingTableProps) {
	const { search } = props
	const { data: listings } = useSuspenseQuery(getListingsQueryOptions())
	const stock = useQuery(getStockQueryOptions()).data
	const isSplit = useMediaQuery(splitQuery)
	const navigate = useNavigate()

	if (listings.length === 0) return <NoListings />

	const quantityOf = (listing: Listing) => stock?.get(listing.productId)
	const shops = [...new Set(listings.map((listing) => listing.shopName))].toSorted(compareText)
	const rows = groupByProduct(listings)
		.flatMap((product) => product.listings)
		.filter(
			(listing) =>
				(search.shop === undefined || listing.shopName === search.shop) &&
				(search.status === undefined || listing.status === search.status),
		)

	const columns: ReadonlyArray<TableColumn<Listing>> = [
		{
			key: "picture",
			header: "Picture",
			hideHeader: true,
			className: "w-12",
			cell: (listing) => <ListingThumb listing={listing} className="size-9" />,
		},
		{
			key: "title",
			header: "Listing",
			cell: (listing) => <TitleCell listing={listing} />,
			compare: (left, right) =>
				compareText(productLine(left), productLine(right)) ||
				compareText(left.shopName, right.shopName),
		},
		{
			key: "shop",
			header: "Shop",
			className: "w-24",
			cell: (listing) => (
				<span className="flex flex-col">
					<span className="truncate">{listing.shopName}</span>
					<Status listing={listing} />
				</span>
			),
			compare: (left, right) => compareText(left.shopName, right.shopName),
		},
		{
			key: "images",
			header: "Images",
			align: "end",
			className: "hidden w-16 @3xl:table-cell",
			cell: (listing) =>
				listing.counts.images === 0 ? (
					<span className="text-muted-foreground">–</span>
				) : (
					`${listing.counts.imagesMade}/${listing.counts.images}`
				),
		},
		{
			key: "price",
			header: "Price",
			align: "end",
			className: "w-20",
			cell: (listing) => formatYen(listing.priceYen),
			compare: (left, right) => left.priceYen - right.priceYen,
		},
		{
			key: "stock",
			header: "Stock",
			align: "end",
			className: "w-16",
			cell: (listing) => <Stock quantity={quantityOf(listing)} />,
			compare: (left, right) => (quantityOf(left) ?? -1) - (quantityOf(right) ?? -1),
		},
		{
			key: "updated",
			header: "Updated",
			align: "end",
			className: "w-20",
			cell: (listing) => (
				<time
					dateTime={listing.updatedAt.toISOString()}
					title={`${formatDateOf(listing.updatedAt)} ${japanClock(listing.updatedAt)}`}
					className="text-muted-foreground"
				>
					{formatDateOf(listing.updatedAt)}
				</time>
			),
			compare: (left, right) => left.updatedAt.getTime() - right.updatedAt.getTime(),
		},
	]

	const select = (id: string) => {
		if (isSplit) {
			props.onSearch({ selected: id })

			return
		}

		void navigate({ to: "/listings/$id", params: { id } })
	}

	const count =
		rows.length === listings.length
			? `${listings.length} listings`
			: `${rows.length} of ${listings.length} listings`

	return (
		<div
			className={cn(
				"flex flex-col gap-6",
				isSplit && "grid grid-cols-[minmax(0,1fr)_minmax(22rem,40%)] items-start",
			)}
		>
			<section aria-label="Listings" className="@container flex min-w-0 flex-col gap-3">
				<header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
					<div className="flex items-baseline gap-3">
						<h1 className="type-large">Listings</h1>
						<p className="text-sm text-muted-foreground">{count}</p>
					</div>
					<Filters shops={shops} search={search} onSearch={props.onSearch} />
				</header>
				<DataTable
					label="Listings"
					rows={rows}
					columns={columns}
					rowKey={(listing) => listing.id}
					selectedKey={isSplit ? search.selected : undefined}
					sort={tableSortOf(search)}
					onSortChange={(sort) => props.onSearch(searchOfSort(sort))}
					onSelect={select}
					arrowsSelect={isSplit}
					item={(listing) => <PhoneItem listing={listing} quantity={quantityOf(listing)} />}
					empty={
						<div className="flex flex-col items-start gap-2 rounded-md border border-dashed p-6 text-sm">
							<p>No listing matches these filters.</p>
							<Button
								variant="outline"
								size="sm"
								onClick={() => props.onSearch({ shop: undefined, status: undefined })}
							>
								Clear filters
							</Button>
						</div>
					}
				/>
			</section>
			{isSplit && <SidePanel selected={search.selected} />}
		</div>
	)
}
