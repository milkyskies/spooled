import { Effect } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { getCashTotal } from "../../application/use-case/get-cash-total"
import { GetOwnPrintsInput, getOwnPrints } from "../../application/use-case/get-own-prints"
import {
	GetPrintStatisticsInput,
	getPrintStatistics,
} from "../../application/use-case/get-print-statistics"
import { GetYearReportInput, getYearReport } from "../../application/use-case/get-year-report"
import { CashTotal } from "../../domain/models/cash-total"
import { Failure } from "../../domain/models/failure"
import { OwnPrints } from "../../domain/models/own-prints"
import { PrintStatistics } from "../../domain/models/print-statistics"
import { YearReport } from "../../domain/models/year-report"
import type { ExpenseRepository } from "../../domain/repositories/expense-repository"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { SpoolRepository } from "../../domain/repositories/spool-repository"
import type { FailureLog } from "../../domain/services/failure-log"
import { answerTool } from "./tool-failure"

const GetYearReportTool = Tool.make("GetYearReport", {
	description:
		"Read the money in and out for one calendar year in Japan, in yen. revenueYen is items plus shipping charged on orders placed that year that are not cancelled or refunded, and platformFeesYen is the fees of those orders. postageYen is every parcel shipped that year. spoolPurchasesYen is every spool bought that year. expensesYen is the year's expenses with no depreciation, and depreciationYen is this year's share of the depreciated ones. profitYen is revenue minus all the others. The same report downloads as CSV from GET /api/reports/year/:year?format=csv.",
	parameters: GetYearReportInput,
	success: YearReport,
	failure: Failure,
}).annotate(Tool.Readonly, true)

const GetCashTotalTool = Tool.make("GetCashTotal", {
	description:
		"Read the all-time cash total in yen. inYen is items plus shipping charged on orders not cancelled or refunded, minus their platform fees and minus the postage of every parcel. outYen is every spool and every expense at its full price, with no depreciation. netYen is in minus out, negative until everything spent is earned back.",
	success: CashTotal,
	failure: Failure,
}).annotate(Tool.Readonly, true)

const GetOwnPrintsTool = Tool.make("GetOwnPrints", {
	description:
		"Read what the owner's own prints used: the print jobs with purpose personal or gift, whatever their outcome. filamentCostYen is their filament at the price of each spool it came from, grams is how much, and printCount is how many jobs. Electricity is left out. This filament is also inside GetCashTotal and GetYearReport as spool purchases, so do not add it to their spending or take it away. Pass a year to count only the prints started that year in Japan.",
	parameters: GetOwnPrintsInput,
	success: OwnPrints,
	failure: Failure,
}).annotate(Tool.Readonly, true)

const GetPrintStatisticsTool = Tool.make("GetPrintStatistics", {
	description:
		"Read statistics of the recorded print jobs only: counts, minutes, grams and the success rate, by month, design and filament. stock is the stock prints that are not flagged for review, and months, designs and filaments count only those. apart lists every other print separately and never mixes it into stock: review (flagged for review, whatever the purpose), test, personal and gift. The success rate is completed divided by completed plus failed, in percent, and null when none did either, so cancelled runs stay out of it. A run with no recorded minutes or grams adds nothing to them and is counted in runsWithoutMinutes and runsWithoutGrams, so the totals are at least what they show. No money is worked out here. Pass a year to count only the prints started that year in Japan.",
	parameters: GetPrintStatisticsInput,
	success: PrintStatistics,
	failure: Failure,
}).annotate(Tool.Readonly, true)

export const ReportsToolkit = Toolkit.make(
	GetYearReportTool,
	GetCashTotalTool,
	GetOwnPrintsTool,
	GetPrintStatisticsTool,
)

export const ReportsToolHandlersLive = ReportsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			FailureLog | OrderRepository | SpoolRepository | ExpenseRepository | PrintJobRepository
		>()

		return {
			GetYearReport: (input) => getYearReport(input).pipe(answerTool(services)),
			GetCashTotal: () => getCashTotal({}).pipe(answerTool(services)),
			GetOwnPrints: (input) => getOwnPrints(input).pipe(answerTool(services)),
			GetPrintStatistics: (input) => getPrintStatistics(input).pipe(answerTool(services)),
		}
	}),
)
