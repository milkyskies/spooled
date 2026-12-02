import { queryOptions } from "@tanstack/react-query"
import { SpoolChange } from "@/models/spool-change"
import { spoolsListSpoolChanges } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { spoolKeys } from "./spool-keys"

export const getSpoolChangesQueryOptions = (id: string) =>
	queryOptions({
		queryKey: spoolKeys.changes(id),
		queryFn: async () => {
			const response = await spoolsListSpoolChanges(encodeURIComponent(id))

			if (response.status !== 200) {
				throw new UnexpectedResponse("ListSpoolChanges", response.status, response.data)
			}

			return response.data.map(SpoolChange.fromApi)
		},
	})
