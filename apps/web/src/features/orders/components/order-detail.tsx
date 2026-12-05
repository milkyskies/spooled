import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronLeft, Maximize2 } from "lucide-react"
import { type ReactNode, useState } from "react"
import { OrderStatusText, PaidDate, ShipBy } from "@/features/orders/components/order-marks"
import { RecordShipmentForm } from "@/features/orders/components/record-shipment-form"
import {
	methodLabels,
	nextStatuses,
	statusActionLabels,
	statusLabels,
} from "@/features/orders/order-wording"
import { countByPlate, plateCountText, runsForOrder } from "@/features/queue/owed-prints"
import { DetailPanel } from "@/features/shared/components/detail-panel"
import { Panel } from "@/features/shared/components/panel"
import { problemText } from "@/features/shared/problem-text"
import { Button, buttonVariants } from "@/features/shared/ui/button"
import { useListBesideDetail } from "@/features/shared/use-media-query"
import { formatDate, formatYen, todayIso, yenOrUnknown } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Order, OrderItem } from "@/models/order"
import type { OrderStatus } from "@/models/sold-order"
import { getListingsQueryOptions } from "@/services/api/listing/get-listings-query-options"
import { getOrdersQueryOptions } from "@/services/api/order/get-orders-query-options"
import { useUpdateOrder } from "@/services/api/order/use-update-order"
import { getPlatformNamesQueryOptions } from "@/services/api/platform/get-platform-names-query-options"
import { getProductsQueryOptions } from "@/services/api/product/get-products-query-options"
import { getOwedPrintsQueryOptions } from "@/services/api/queue/get-owed-prints-query-options"
import { getStockQueryOptions } from "@/services/api/stock/get-stock-query-options"

interface OrderPageProps {
	id: string
}

interface OrderPanelProps {
	id: string
	onClose: () => void
}

interface OrderProps {
	order: Order
}

interface ItemRowProps {
	item: OrderItem
}

interface MoneyLineProps {
	label: string
	children: ReactNode
	strong?: boolean
}

const linkClass = "font-medium underline underline-offset-4 hover:text-foreground"

// A cancel or refund changes the books and puts stock back, so it asks once before it is sent.
const asksFirst = (status: OrderStatus) => status === "cancelled" || status === "refunded"

const confirmText: Partial<Record<OrderStatus, string>> = {
	cancelled: "Cancel this order? Its items go back on the shelf.",
	refunded: "Mark this order refunded? A paid order's items go back on the shelf.",
}

const useOrder = (id: string) => {
	const { data: orders } = useSuspenseQuery(getOrdersQueryOptions())

	return orders.find((order) => order.id === id)
}

const useShopName = (key: string) => useQuery(getPlatformNamesQueryOptions()).data?.get(key) ?? key

function BackToOrders() {
	return (
		<Link
			to="/orders"
			className="-ml-1 flex min-h-11 w-fit items-center gap-1 pr-2 text-sm font-medium hover:underline"
		>
			<ChevronLeft aria-hidden className="size-5" />
			All orders
		</Link>
	)
}

function OrderTitle(props: OrderProps & { as: "h1" | "h2" }) {
	const Heading = props.as
	const shopName = useShopName(props.order.platformKey)

	return (
		<div className="flex min-w-0 flex-col gap-0.5">
			<Heading className={cn(props.as === "h1" ? "type-large" : "type-title", "wrap-anywhere")}>
				{shopName} {props.order.platformOrderId}
			</Heading>
			<p className="flex flex-wrap items-baseline gap-x-3 text-sm text-muted-foreground">
				<OrderStatusText order={props.order} />
				<span>
					Paid <PaidDate order={props.order} />
				</span>
			</p>
		</div>
	)
}

function ItemRow(props: ItemRowProps) {
	const { item } = props
	const products = useQuery(getProductsQueryOptions()).data
	const listings = useQuery(getListingsQueryOptions()).data
	const stock = useQuery(getStockQueryOptions()).data
	const besideDetail = useListBesideDetail()
	const product = products?.find((entry) => entry.id === item.productId)
	const productName = product?.title ?? item.productSku
	const listing = listings?.find((entry) => entry.id === item.listingId)
	const onShelf = stock?.get(item.productId)

	return (
		<li className="flex flex-col gap-0.5 py-2">
			<div className="flex items-baseline justify-between gap-3">
				<span className="min-w-0 wrap-anywhere">
					<span className="font-medium tabular-nums">{item.quantity}×</span>{" "}
					{/* The Products page holds a product in its panel from 1024 px, and on a phone on its own page. The status "all" keeps a retired product in the table. */}
					{besideDetail ? (
						<Link
							to="/products"
							search={{ product: item.productId, status: "all" }}
							className={linkClass}
						>
							{productName}
						</Link>
					) : (
						<Link to="/products/$id" params={{ id: item.productId }} className={linkClass}>
							{productName}
						</Link>
					)}
				</span>
				<span className="shrink-0 tabular-nums">
					{formatYen(item.quantity * item.unitPriceYen)}
				</span>
			</div>
			<p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
				<span>{item.productSku}</span>
				<span>{formatYen(item.unitPriceYen)} each</span>
				<span className={cn(onShelf !== undefined && onShelf < 0 && "font-medium text-late")}>
					{onShelf === undefined ? "No stock count" : `${onShelf} on the shelf`}
				</span>
				{listing && (
					<Link to="/listings/$id" params={{ id: listing.id }} className={linkClass}>
						Listing
					</Link>
				)}
			</p>
		</li>
	)
}

function StillToPrint(props: OrderProps) {
	const owed = useQuery(getOwedPrintsQueryOptions()).data

	if (owed === undefined) return null

	const plates = countByPlate(runsForOrder(owed.runs, props.order.id))
	const skus = new Set(props.order.items.map((item) => item.productSku))
	const unplanned = owed.unplanned.filter((entry) => skus.has(entry.productSku))

	if (props.order.status !== "paid") return null

	return (
		<Panel title="Still to print" as="h3">
			{plates.length === 0 && unplanned.length === 0 ? (
				<p className="text-sm text-muted-foreground">Nothing. The shelf covers every item.</p>
			) : (
				<ul className="flex flex-col gap-1 text-sm">
					{plates.map((plate) => (
						<li key={plate.plateId}>
							<Link to="/designs/$slug" params={{ slug: plate.designSlug }} className={linkClass}>
								{plateCountText(plate)}
							</Link>
						</li>
					))}
					{unplanned.map((entry) => (
						<li key={entry.productSku} className="text-late">
							{entry.productSku}: {entry.short} short, and no plate makes it
						</li>
					))}
				</ul>
			)}
		</Panel>
	)
}

function MoneyLine(props: MoneyLineProps) {
	return (
		<div className={cn("flex justify-between gap-3", props.strong && "border-t pt-1 font-medium")}>
			<dt>{props.label}</dt>
			<dd className="tabular-nums">{props.children}</dd>
		</div>
	)
}

function Money(props: OrderProps) {
	const { order } = props

	return (
		<Panel title="Money" as="h3">
			<dl className="flex flex-col gap-1 text-sm">
				<MoneyLine label="Price of the items">{formatYen(order.itemsTotalYen)}</MoneyLine>
				<MoneyLine label="Shipping the buyer paid">{formatYen(order.shippingChargedYen)}</MoneyLine>
				<MoneyLine label={order.feeIsActual ? "Shop fee" : "Shop fee, estimated"}>
					−{formatYen(order.feeYen)}
				</MoneyLine>
				<MoneyLine label="Postage">
					{order.shipments.length === 0 ? "Not shipped" : `−${formatYen(order.postageYen)}`}
				</MoneyLine>
				<MoneyLine label="What is left" strong>
					{formatYen(order.netYen)}
				</MoneyLine>
				<MoneyLine label="After the print cost">{yenOrUnknown(order.marginYen)}</MoneyLine>
			</dl>
		</Panel>
	)
}

function Shipments(props: OrderProps) {
	if (props.order.shipments.length === 0) return null

	return (
		<Panel title="Shipments" as="h3">
			<ul className="flex flex-col gap-1 text-sm">
				{props.order.shipments.map((shipment) => (
					<li key={shipment.id} className="flex flex-wrap gap-x-3">
						<span>{formatDate(shipment.shippedOn)}</span>
						<span>{methodLabels[shipment.method]}</span>
						<span className="tabular-nums">{formatYen(shipment.postageYen)}</span>
						{shipment.trackingNumber && (
							<span className="wrap-anywhere text-muted-foreground">{shipment.trackingNumber}</span>
						)}
					</li>
				))}
			</ul>
		</Panel>
	)
}

function Actions(props: OrderProps) {
	const { order } = props
	const update = useUpdateOrder()
	const [shipping, setShipping] = useState(false)
	const [asking, setAsking] = useState<OrderStatus | undefined>(undefined)
	const statuses = nextStatuses(order.status)

	const change = (status: OrderStatus) => {
		if (update.isPending) return

		update.mutate(
			{ orderId: order.id, change: { status } },
			{ onSuccess: () => setAsking(undefined) },
		)
	}

	if (shipping) {
		return (
			<Panel title="Record shipment" as="h3">
				<RecordShipmentForm order={order} onDone={() => setShipping(false)} />
			</Panel>
		)
	}

	if (asking !== undefined) {
		return (
			<div role="alertdialog" className="flex flex-col gap-2 tile p-3 text-sm">
				<p className="font-medium">{confirmText[asking]}</p>
				<div className="flex flex-wrap gap-2">
					<Button variant="destructive" disabled={update.isPending} onClick={() => change(asking)}>
						{statusActionLabels[asking]}
					</Button>
					<Button variant="ghost" onClick={() => setAsking(undefined)}>
						Keep it {statusLabels[order.status].toLowerCase()}
					</Button>
				</div>
				{update.isError && (
					<p className="font-medium text-late">
						{problemText("The status did not change", update.error)}
					</p>
				)}
			</div>
		)
	}

	if (order.status !== "paid" && statuses.length === 0) return null

	return (
		<div className="flex flex-col gap-2">
			<div className="flex flex-wrap gap-2">
				{order.status === "paid" && (
					<Button onClick={() => setShipping(true)}>Record shipment</Button>
				)}
				{statuses.map((status) => (
					<Button
						key={status}
						variant="outline"
						disabled={update.isPending}
						onClick={() => (asksFirst(status) ? setAsking(status) : change(status))}
					>
						{statusActionLabels[status]}
					</Button>
				))}
			</div>
			{update.isError && (
				<p className="text-sm font-medium text-late">
					{problemText("The status did not change", update.error)}
				</p>
			)}
		</div>
	)
}

function OrderBody(props: OrderProps) {
	const { order } = props
	const today = todayIso()

	return (
		<div className="flex flex-col gap-5">
			{order.status === "paid" && (
				<div className="flex items-baseline gap-2 text-sm">
					<span className="text-muted-foreground">Ship by</span>
					<ShipBy order={order} today={today} className="flex-row flex-wrap gap-x-2" />
				</div>
			)}
			<Actions order={order} />
			<Panel title="Items" as="h3">
				<ul className="flex flex-col divide-y">
					{order.items.map((item) => (
						<ItemRow key={`${item.productId}-${item.listingId}`} item={item} />
					))}
				</ul>
			</Panel>
			<StillToPrint order={order} />
			<Money order={order} />
			<Shipments order={order} />
			{order.notes && (
				<Panel title="Notes" as="h3">
					<p className="text-sm whitespace-pre-line wrap-anywhere">{order.notes}</p>
				</Panel>
			)}
		</div>
	)
}

// One order on its own page, for a direct link and for a phone, where the list leaves no room beside it.
export function OrderPage(props: OrderPageProps) {
	const order = useOrder(props.id)

	if (!order) {
		return (
			<div className="flex flex-col gap-2">
				<BackToOrders />
				<p className="text-sm">This order does not exist.</p>
			</div>
		)
	}

	return (
		<div className="flex max-w-2xl flex-col gap-4">
			<BackToOrders />
			<OrderTitle order={order} as="h1" />
			<OrderBody order={order} />
		</div>
	)
}

// The chosen row of the Orders table, beside it.
export function OrderPanel(props: OrderPanelProps) {
	const order = useOrder(props.id)

	if (!order) {
		return (
			<DetailPanel label="Order" title="Not found" onClose={props.onClose}>
				<p className="p-3 text-sm">This order does not exist.</p>
			</DetailPanel>
		)
	}

	return (
		<DetailPanel
			label={`Order ${order.platformOrderId}`}
			title={<OrderTitle order={order} as="h2" />}
			actions={
				<Link
					to="/orders/$id"
					params={{ id: order.id }}
					aria-label="Open the full page"
					title="Open the full page"
					className={buttonVariants({ variant: "ghost", size: "icon-lg" })}
				>
					<Maximize2 aria-hidden />
				</Link>
			}
			onClose={props.onClose}
		>
			<div className="p-3">
				<OrderBody order={order} />
			</div>
		</DetailPanel>
	)
}
