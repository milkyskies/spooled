import { Effect } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { getCashTotal } from "../../application/use-case/get-cash-total"
import { GetOwnPrintsInput, getOwnPrints } from "../../application/use-case/get-own-prints"
import { GetYearReportInput, getYearReport } from "../../application/use-case/get-year-report"
import { CashTotal } from "../../domain/models/cash-total"
import { OwnPrints } from "../../domain/models/own-prints"
import { YearReport } from "../../domain/models/year-report"
import type { ExpenseRepository } from "../../domain/repositories/expense-repository"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { SpoolRepository } from "../../domain/repositories/spool-repository"

const GetYearReportTool = Tool.make("GetYearReport", {
	description:
		"Read the money in and out for one calendar year in Japan, in yen. revenueYen is items plus shipping charged on orders placed that year that are not cancelled or refunded, and platformFeesYen is the fees of those orders. postageYen is every parcel shipped that year. spoolPurchasesYen is every spool bought that year. expensesYen is the year's expenses with no depreciation, and depreciationYen is this year's share of the depreciated ones. profitYen is revenue minus all the others. The same report downloads as CSV from GET /api/reports/year/:year?format=csv.",
	parameters: GetYearReportInput,
	success: YearReport,
}).annotate(Tool.Readonly, true)

const GetCashTotalTool = Tool.make("GetCashTotal", {
	description:
		"Read the all-time cash total in yen. inYen is items plus shipping charged on orders not cancelled or refunded, minus their platform fees and minus the postage of every parcel. outYen is every spool and every expense at its full price, with no depreciation. netYen is in minus out, negative until everything spent is earned back.",
	success: CashTotal,
}).annotate(Tool.Readonly, true)

const GetOwnPrintsTool = Tool.make("GetOwnPrints", {
	description:
		"Read what the owner's own prints used: the print jobs with purpose personal or gift, whatever their outcome. filamentCostYen is their filament at the price of each spool it came from, grams is how much, and printCount is how many jobs. Electricity is left out. This filament is also inside GetCashTotal and GetYearReport as spool purchases, so do not add it to their spending or take it away. Pass a year to count only the prints started that year in Japan.",
	parameters: GetOwnPrintsInput,
	success: OwnPrints,
}).annotate(Tool.Readonly, true)

export const ReportsToolkit = Toolkit.make(GetYearReportTool, GetCashTotalTool, GetOwnPrintsTool)

export const ReportsToolHandlersLive = ReportsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			OrderRepository | SpoolRepository | ExpenseRepository | PrintJobRepository
		>()

		return {
			GetYearReport: (input) => getYearReport(input).pipe(Effect.provide(services), Effect.orDie),
			GetCashTotal: () => getCashTotal({}).pipe(Effect.provide(services), Effect.orDie),
			GetOwnPrints: (input) => getOwnPrints(input).pipe(Effect.provide(services), Effect.orDie),
		}
	}),
)
