import { queryOptions } from "@tanstack/react-query"
import { OwnPrints } from "@/models/own-prints"
import { reportsGetOwnPrints } from "@/services/api/_generated/spooled"
import { reportKeys } from "./report-keys"

// Omit the year for all time.
export const getOwnPrintsQueryOptions = (year?: number) =>
	queryOptions({
		queryKey: reportKeys.ownPrints(year),
		queryFn: async () => {
			const response = await reportsGetOwnPrints(
				year === undefined ? undefined : { year: String(year) },
			)

			return OwnPrints.fromApi(response.data)
		},
	})
