import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { ChevronRight } from "lucide-react"
import { OrderPanel } from "@/features/orders/components/order-detail"
import { OrderStatusText, PaidDate, ShipBy } from "@/features/orders/components/order-marks"
import {
	inStatusGroup,
	itemsText,
	statusGroupLabels,
	totalPaidYen,
} from "@/features/orders/order-wording"
import {
	hasFilter,
	type OrdersSearch,
	type OrdersSearchChange,
	searchOfSort,
	statusGroups,
	tableSortOf,
} from "@/features/orders/orders-search"
import { DataTable, type TableColumn } from "@/features/shared/components/data-table"
import { EmptyDetailPanel } from "@/features/shared/components/detail-panel"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { Button } from "@/features/shared/ui/button"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"
import { useListBesideDetail } from "@/features/shared/use-media-query"
import { formatYen, todayIso } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Order } from "@/models/order"
import { getOrdersQueryOptions } from "@/services/api/order/get-orders-query-options"
import { getPlatformNamesQueryOptions } from "@/services/api/platform/get-platform-names-query-options"

interface OrderTableProps {
	search: OrdersSearch
	onSearch: (change: OrdersSearchChange) => void
}

interface Shop {
	readonly key: string
	readonly name: string
}

interface FiltersProps {
	shops: ReadonlyArray<Shop>
	search: OrdersSearch
	onSearch: (change: OrdersSearchChange) => void
}

interface PhoneItemProps {
	order: Order
	shopName: string
	today: string
}

const clearFilters: OrdersSearchChange = { shop: undefined, status: undefined }

function NoOrders() {
	return (
		<div className="tile flex min-h-44 flex-col items-center justify-center gap-2 px-4 py-6 text-center">
			<p className="type-title">No orders yet</p>
			<p className="max-w-prose text-sm text-balance text-muted-foreground">
				Claude records an order from the shop's mail through MCP. Each order then stands here with
				its items, its ship-by date and what is left of the money.
			</p>
		</div>
	)
}

function PhoneItem(props: PhoneItemProps) {
	const { order } = props

	return (
		<Link
			to="/orders/$id"
			params={{ id: order.id }}
			className="flex min-h-16 items-center gap-3 px-1 py-2 hover:bg-muted"
		>
			<span className="flex min-w-0 flex-1 flex-col gap-0.5">
				<span className="flex items-baseline justify-between gap-3">
					<span className="truncate font-medium">{itemsText(order)}</span>
					<span className="shrink-0 tabular-nums">{formatYen(totalPaidYen(order))}</span>
				</span>
				<span className="truncate text-xs text-muted-foreground">
					{props.shopName} {order.platformOrderId}
				</span>
				<span className="flex flex-wrap items-baseline gap-x-3 text-sm">
					<OrderStatusText order={order} />
					<span className="text-xs text-muted-foreground">
						Paid <PaidDate order={order} />
					</span>
					<ShipBy order={order} today={props.today} className="flex-row gap-x-2 text-xs" />
				</span>
			</span>
			<ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
		</Link>
	)
}

function Filters(props: FiltersProps) {
	return (
		<div className="flex flex-wrap items-center gap-2">
			<NativeSelect
				aria-label="Status"
				size="sm"
				value={props.search.status ?? ""}
				onChange={(event) =>
					props.onSearch({ status: statusGroups.find((group) => group === event.target.value) })
				}
			>
				<NativeSelectOption value="">Every status</NativeSelectOption>
				{statusGroups.map((group) => (
					<NativeSelectOption key={group} value={group}>
						{statusGroupLabels[group]}
					</NativeSelectOption>
				))}
			</NativeSelect>
			<NativeSelect
				aria-label="Shop"
				size="sm"
				value={props.search.shop ?? ""}
				onChange={(event) => props.onSearch({ shop: event.target.value || undefined })}
			>
				<NativeSelectOption value="">Every shop</NativeSelectOption>
				{props.shops.map((shop) => (
					<NativeSelectOption key={shop.key} value={shop.key}>
						{shop.name}
					</NativeSelectOption>
				))}
			</NativeSelect>
			{hasFilter(props.search) && (
				<Button variant="ghost" size="sm" onClick={() => props.onSearch(clearFilters)}>
					Clear filters
				</Button>
			)}
		</div>
	)
}

export function OrderTable(props: OrderTableProps) {
	const { search } = props
	const { data: orders } = useSuspenseQuery(getOrdersQueryOptions())
	const platformNames = useQuery(getPlatformNamesQueryOptions()).data
	const besideDetail = useListBesideDetail()
	const navigate = useNavigate()
	const today = todayIso()

	if (orders.length === 0) return <NoOrders />

	const shopName = (key: string) => platformNames?.get(key) ?? key
	const shops = [...new Set(orders.map((order) => order.platformKey))]
		.map((key) => ({ key, name: shopName(key) }))
		.toSorted((left, right) => left.name.localeCompare(right.name, "ja"))
	const rows = orders.filter(
		(order) =>
			(search.shop === undefined || order.platformKey === search.shop) &&
			(search.status === undefined || inStatusGroup(order.status, search.status)),
	)
	const waiting = orders.filter((order) => order.status === "paid").length

	const columns: ReadonlyArray<TableColumn<Order>> = [
		{
			key: "order",
			header: "Order",
			className: "w-32",
			cell: (order) => (
				<span className="flex min-w-0 flex-col">
					<span className="truncate font-medium" title={order.platformOrderId}>
						{order.platformOrderId}
					</span>
					<span className="truncate text-xs text-muted-foreground @3xl:hidden">
						{shopName(order.platformKey)}
					</span>
				</span>
			),
			sortValue: (order) => order.platformOrderId,
		},
		{
			key: "shop",
			header: "Shop",
			className: "hidden w-24 @3xl:table-cell",
			cell: (order) => <span className="block truncate">{shopName(order.platformKey)}</span>,
			sortValue: (order) => shopName(order.platformKey),
		},
		{
			key: "items",
			header: "Items",
			cell: (order) => (
				<span className="flex min-w-0 flex-col">
					{order.items.map((item) => (
						<span
							key={`${item.productId}-${item.listingId}`}
							className="truncate"
							title={item.productSku}
						>
							<span className="tabular-nums">{item.quantity}×</span> {item.productSku}
						</span>
					))}
				</span>
			),
		},
		{
			key: "paid",
			header: "Paid",
			className: "hidden w-20 @4xl:table-cell",
			cell: (order) => <PaidDate order={order} />,
			sortValue: (order) => order.orderedAt.getTime(),
			firstDirection: "desc",
		},
		{
			key: "shipBy",
			header: "Ship by",
			className: "w-24",
			cell: (order) => <ShipBy order={order} today={today} />,
			sortValue: (order) => order.shipBy,
		},
		{
			key: "status",
			header: "Status",
			className: "w-24",
			cell: (order) => <OrderStatusText order={order} />,
			sortValue: (order) => order.status,
		},
		{
			key: "total",
			header: "Total",
			align: "end",
			className: "w-20",
			cell: (order) => formatYen(totalPaidYen(order)),
			sortValue: totalPaidYen,
		},
	]

	const open = (id: string) => void navigate({ to: "/orders/$id", params: { id } })

	const count =
		rows.length === orders.length
			? `${orders.length} orders · ${waiting} waiting`
			: `${rows.length} of ${orders.length} orders`

	return (
		<div
			className={cn(
				"flex flex-col gap-6",
				besideDetail && "grid grid-cols-[minmax(0,1fr)_clamp(20rem,34%,32rem)] items-start",
			)}
		>
			<section aria-label="Orders" className="@container flex min-w-0 flex-col gap-3">
				<header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
					<div className="flex items-baseline gap-3">
						<h1 className="type-large">Orders</h1>
						<p className="text-sm text-muted-foreground">{count}</p>
					</div>
					<Filters shops={shops} search={search} onSearch={props.onSearch} />
				</header>
				<DataTable
					label="Orders"
					rows={rows}
					columns={columns}
					rowId={(order) => order.id}
					selectedId={search.selected}
					sort={tableSortOf(search)}
					onSortChange={(sort) => props.onSearch(searchOfSort(sort))}
					onSelect={(id) => props.onSearch({ selected: id })}
					onOpen={open}
					openOnClick={!besideDetail}
					item={(order) => (
						<PhoneItem order={order} shopName={shopName(order.platformKey)} today={today} />
					)}
					empty={
						<div className="flex flex-col items-start gap-2">
							<p>No order matches these filters.</p>
							<Button variant="outline" size="sm" onClick={() => props.onSearch(clearFilters)}>
								Clear filters
							</Button>
						</div>
					}
				/>
			</section>
			{besideDetail && search.selected === undefined && (
				<EmptyDetailPanel>
					Choose an order to see its items, what is still to print and the money, and to record the
					shipment. Up and down move between rows, and Enter opens the full page.
				</EmptyDetailPanel>
			)}
			{besideDetail && search.selected !== undefined && (
				<PanelBoundary key={search.selected}>
					<OrderPanel
						id={search.selected}
						onClose={() => props.onSearch({ selected: undefined })}
					/>
				</PanelBoundary>
			)}
		</div>
	)
}
