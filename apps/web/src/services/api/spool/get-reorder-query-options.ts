import { queryOptions } from "@tanstack/react-query"
import { ReorderForecast } from "@/models/reorder"
import { spoolsGetReorderForecast } from "@/services/api/_generated/spooled"
import { spoolKeys } from "./spool-keys"

export const getReorderQueryOptions = () =>
	queryOptions({
		queryKey: spoolKeys.reorder(),
		queryFn: async () => {
			const body = await spoolsGetReorderForecast()

			return ReorderForecast.fromApi(body)
		},
		refetchInterval: 1000 * 60 * 5,
	})
