import { Option } from "effect"
import type { Expense } from "../models/expense"
import type { OrderRecord } from "../models/order"
import type { Spool } from "../models/spool"
import type { CalendarDate } from "../models/values"
import { YearReport } from "../models/year-report"
import { depreciationInYear } from "./depreciation"
import { japanDate } from "./japan-date"

const total = <A>(items: ReadonlyArray<A>, yen: (item: A) => number): number =>
	items.reduce((sum, item) => sum + yen(item), 0)

export const yearReport = ({
	year,
	orders,
	spools,
	expenses,
}: {
	readonly year: number
	// Every order, spool and expense on record, because a parcel or an asset can belong to a later year than its purchase or order.
	readonly orders: ReadonlyArray<OrderRecord>
	readonly spools: ReadonlyArray<Pick<Spool, "purchasedOn" | "priceYen">>
	readonly expenses: ReadonlyArray<Expense>
}): YearReport => {
	const inYear = (date: CalendarDate) => Number(date.slice(0, 4)) === year
	const sales = orders.filter(
		(order) =>
			order.status !== "cancelled" &&
			order.status !== "refunded" &&
			inYear(japanDate(order.orderedAt)),
	)
	// Postage was paid whatever happened to the order afterwards, in the year the parcel was sent.
	const parcels = orders
		.flatMap((order) => order.shipments)
		.filter((shipment) => inYear(shipment.shippedOn))

	const revenueYen = total(sales, (order) => order.itemsTotalYen + order.shippingChargedYen)
	const platformFeesYen = total(sales, (order) => order.feeYen)
	const postageYen = total(parcels, (shipment) => shipment.postageYen)
	const spoolPurchasesYen = total(
		spools.filter((spool) => inYear(spool.purchasedOn)),
		(spool) => spool.priceYen,
	)
	const expensesYen = total(
		expenses.filter(
			(expense) => Option.isNone(expense.depreciationYears) && inYear(expense.spentOn),
		),
		(expense) => expense.amountYen,
	)
	const depreciationYen = total(expenses, (expense) =>
		Option.match(expense.depreciationYears, {
			onNone: () => 0,
			onSome: (depreciationYears) => depreciationInYear({ ...expense, depreciationYears }, year),
		}),
	)

	return new YearReport({
		year,
		revenueYen,
		platformFeesYen,
		postageYen,
		spoolPurchasesYen,
		expensesYen,
		depreciationYen,
		profitYen:
			revenueYen - platformFeesYen - postageYen - spoolPurchasesYen - expensesYen - depreciationYen,
	})
}
