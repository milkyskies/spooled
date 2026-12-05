import { shipByMark, statusLabels, urgencyClass } from "@/features/orders/order-wording"
import { formatDate, formatDayOfYear, japanDay } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Order } from "@/models/order"

interface OrderProps {
	order: Order
}

interface ShipByProps extends OrderProps {
	today: string
	className?: string
}

export function OrderStatusText(props: OrderProps) {
	const { status } = props.order

	return (
		<span
			className={cn(
				"text-xs",
				status === "paid" && "font-medium",
				(status === "cancelled" || status === "refunded") && "text-muted-foreground",
			)}
		>
			{statusLabels[status]}
		</span>
	)
}

export function PaidDate(props: OrderProps) {
	const day = japanDay(props.order.orderedAt)

	return (
		<time dateTime={day} title={formatDayOfYear(day)}>
			{formatDate(day)}
		</time>
	)
}

export function ShipBy(props: ShipByProps) {
	const mark = shipByMark(props.order, props.today)

	if (props.order.shipBy === undefined && mark.text === "") {
		return <span className="text-muted-foreground">–</span>
	}

	return (
		<span className={cn("flex flex-col", props.className)}>
			{props.order.shipBy !== undefined && (
				<time dateTime={props.order.shipBy} title={formatDayOfYear(props.order.shipBy)}>
					{formatDate(props.order.shipBy)}
				</time>
			)}
			{mark.text !== "" && (
				<span className={cn("text-xs whitespace-nowrap", urgencyClass[mark.urgency])}>
					{mark.text}
				</span>
			)}
		</span>
	)
}
