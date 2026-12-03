import { queryOptions } from "@tanstack/react-query"
import { Spool } from "@/models/spool"
import { spoolsListSpools } from "@/services/api/_generated/spooled"
import { spoolKeys } from "./spool-keys"

export const getSpoolSearchQueryOptions = (search: string) =>
	queryOptions({
		queryKey: spoolKeys.search(search),
		queryFn: async () => {
			const body = await spoolsListSpools({ search })

			return body.map(Spool.fromApi)
		},
	})
