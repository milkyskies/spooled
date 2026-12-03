import { queryOptions } from "@tanstack/react-query"
import { YearReport } from "@/models/year-report"
import { reportsGetYearReport } from "@/services/api/_generated/spooled"
import { unreadableAnswer } from "@/services/api/api-failure"
import { reportKeys } from "./report-keys"

export const getYearReportQueryOptions = (year: number) =>
	queryOptions({
		queryKey: reportKeys.year(year),
		queryFn: async () => {
			const report = await reportsGetYearReport(String(year), { format: "json" })

			if (typeof report === "string") return unreadableAnswer(report)

			return YearReport.fromApi(report)
		},
	})
