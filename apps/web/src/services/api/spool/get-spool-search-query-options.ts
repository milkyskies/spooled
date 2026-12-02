import { queryOptions } from "@tanstack/react-query"
import { Spool } from "@/models/spool"
import { spoolsListSpools } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { spoolKeys } from "./spool-keys"

export const getSpoolSearchQueryOptions = (search: string) =>
	queryOptions({
		queryKey: spoolKeys.search(search),
		queryFn: async () => {
			const response = await spoolsListSpools({ search })

			if (response.status !== 200) {
				throw new UnexpectedResponse("ListSpools", response.status, response.data)
			}

			return response.data.map(Spool.fromApi)
		},
	})
