import { queryOptions } from "@tanstack/react-query"
import { PrintStatistics } from "@/models/print-statistics"
import { reportsGetPrintStatistics } from "@/services/api/_generated/spooled"
import { reportKeys } from "./report-keys"

// Omit the year for all time.
export const getPrintStatisticsQueryOptions = (year?: number) =>
	queryOptions({
		queryKey: reportKeys.printStatistics(year),
		queryFn: async () => {
			const response = await reportsGetPrintStatistics(
				year === undefined ? undefined : { year: String(year) },
			)

			return PrintStatistics.fromApi(response.data)
		},
	})
