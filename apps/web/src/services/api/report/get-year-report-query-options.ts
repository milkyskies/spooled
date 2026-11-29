import { queryOptions } from "@tanstack/react-query"
import { YearReport } from "@/models/year-report"
import { reportsGetYearReport } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { reportKeys } from "./report-keys"

export const getYearReportQueryOptions = (year: number) =>
	queryOptions({
		queryKey: reportKeys.year(year),
		queryFn: async () => {
			const response = await reportsGetYearReport(String(year), { format: "json" })

			if (typeof response.data === "string") {
				throw new UnexpectedResponse("GetYearReport", response.status, response.data)
			}

			return YearReport.fromApi(response.data)
		},
	})
