import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { getCashTotal } from "../../application/use-case/get-cash-total"
import { getOwnPrints } from "../../application/use-case/get-own-prints"
import { getPrintStatistics } from "../../application/use-case/get-print-statistics"
import { getYearReport } from "../../application/use-case/get-year-report"
import { Api } from "./api"
import { httpFailure } from "./http-failure"
import { yearReportCsv } from "./year-report-csv"

export const ReportsHandlersLive = HttpApiBuilder.group(Api, "reports", (handlers) =>
	handlers
		.handle("getCashTotal", () => getCashTotal({}).pipe(Effect.mapError(httpFailure)))
		.handle("getOwnPrints", ({ query }) => getOwnPrints(query).pipe(Effect.mapError(httpFailure)))
		.handle("getPrintStatistics", ({ query }) =>
			getPrintStatistics(query).pipe(Effect.mapError(httpFailure)),
		)
		.handle("getYearReport", ({ params, query }) =>
			getYearReport(params).pipe(
				Effect.map((report) => (query.format === "csv" ? yearReportCsv(report) : report)),
				Effect.mapError(httpFailure),
			),
		),
)
