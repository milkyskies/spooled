import { queryOptions } from "@tanstack/react-query"
import { ReorderForecast } from "@/models/reorder"
import { spoolsGetReorderForecast } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { spoolKeys } from "./spool-keys"

export const getReorderQueryOptions = () =>
	queryOptions({
		queryKey: spoolKeys.reorder(),
		queryFn: async () => {
			const response = await spoolsGetReorderForecast()

			if (response.status !== 200) {
				throw new UnexpectedResponse("GetReorderForecast", response.status, response.data)
			}

			return ReorderForecast.fromApi(response.data)
		},
		refetchInterval: 1000 * 60 * 5,
	})
