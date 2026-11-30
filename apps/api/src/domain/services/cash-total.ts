import { CashTotal } from "../models/cash-total"
import type { Expense } from "../models/expense"
import type { OrderRecord } from "../models/order"
import type { Spool } from "../models/spool"
import { isSale, total } from "./yen-totals"

export const cashTotal = ({
	orders,
	spools,
	expenses,
}: {
	readonly orders: ReadonlyArray<OrderRecord>
	readonly spools: ReadonlyArray<Pick<Spool, "priceYen">>
	readonly expenses: ReadonlyArray<Pick<Expense, "amountYen">>
}): CashTotal => {
	const sales = total(
		orders.filter(isSale),
		(order) => order.itemsTotalYen + order.shippingChargedYen - order.feeYen,
	)
	// Postage was paid whatever happened to the order afterwards.
	const postage = total(
		orders.flatMap((order) => order.shipments),
		(shipment) => shipment.postageYen,
	)

	const inYen = sales - postage
	const outYen =
		total(spools, (spool) => spool.priceYen) + total(expenses, (expense) => expense.amountYen)

	return new CashTotal({ inYen, outYen, netYen: inYen - outYen })
}
