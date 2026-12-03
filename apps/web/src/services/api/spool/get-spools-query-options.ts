import { queryOptions } from "@tanstack/react-query"
import { Spool } from "@/models/spool"
import { spoolsListSpools } from "@/services/api/_generated/spooled"
import { spoolKeys } from "./spool-keys"

export const getSpoolsQueryOptions = () =>
	queryOptions({
		queryKey: spoolKeys.list(),
		queryFn: async () => {
			const body = await spoolsListSpools()

			return body.map(Spool.fromApi)
		},
		refetchInterval: 1000 * 60,
	})
