import { useSuspenseQuery } from "@tanstack/react-query"
import { countByPlate, plateCountText, runsForOrder } from "@/features/queue/owed-prints"
import { Panel } from "@/features/shared/components/panel"
import { formatDay, todayIso } from "@/lib/format"
import { cn } from "@/lib/utils"
import { getOrdersToShipQueryOptions } from "@/services/api/order/get-orders-to-ship-query-options"
import { getOwedPrintsQueryOptions } from "@/services/api/queue/get-owed-prints-query-options"

const shipLabel = (shipBy: string | undefined, today: string) => {
	if (!shipBy) return "no ship date"
	if (shipBy < today) return `overdue, ${formatDay(shipBy)}`
	if (shipBy === today) return "today"

	return formatDay(shipBy)
}

export function OrdersToShip() {
	const { data: orders } = useSuspenseQuery(getOrdersToShipQueryOptions())
	const { data: owed } = useSuspenseQuery(getOwedPrintsQueryOptions())
	const today = todayIso()
	const stillToPrint = (orderId: string) => countByPlate(runsForOrder(owed.runs, orderId))
	const dueNow = orders.filter((order) => order.shipBy !== undefined && order.shipBy <= today)

	return (
		<Panel
			title="To ship"
			as="h3"
			aside={orders.length > 0 ? `${dueNow.length} today · ${orders.length} paid` : undefined}
		>
			{orders.length === 0 ? (
				<p className="text-sm text-muted-foreground">No paid orders waiting.</p>
			) : (
				<ul className="flex flex-col divide-y">
					{orders.map((order) => {
						const urgent = order.shipBy !== undefined && order.shipBy <= today

						return (
							<li key={order.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
								<div className="min-w-0">
									<p className="truncate font-medium">
										{order.lines.map((line) => `${line.quantity}× ${line.productSku}`).join(", ")}
									</p>
									<p className="truncate text-xs text-muted-foreground">
										{order.platformKey} {order.platformOrderId}
									</p>
									{stillToPrint(order.id).length > 0 && (
										<p className="text-xs wrap-anywhere">
											Still to print: {stillToPrint(order.id).map(plateCountText).join(", ")}
										</p>
									)}
								</div>
								<span className={cn("shrink-0", urgent && "font-medium text-late")}>
									{shipLabel(order.shipBy, today)}
								</span>
							</li>
						)
					})}
				</ul>
			)}
		</Panel>
	)
}
