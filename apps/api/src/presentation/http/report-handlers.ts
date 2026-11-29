import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { getYearReport } from "../../application/use-case/get-year-report"
import { Api } from "./api"
import { yearReportCsv } from "./year-report-csv"

export const ReportsHandlersLive = HttpApiBuilder.group(Api, "reports", (handlers) =>
	handlers.handle("getYearReport", ({ params, query }) =>
		getYearReport(params).pipe(
			Effect.map((report) => (query.format === "csv" ? yearReportCsv(report) : report)),
			Effect.orDie,
		),
	),
)
