import { queryOptions } from "@tanstack/react-query"
import { SpoolChange } from "@/models/spool-change"
import { spoolsListSpoolChanges } from "@/services/api/_generated/spooled"
import { spoolKeys } from "./spool-keys"

export const getSpoolChangesQueryOptions = (id: string) =>
	queryOptions({
		queryKey: spoolKeys.changes(id),
		queryFn: async () => {
			const body = await spoolsListSpoolChanges(encodeURIComponent(id))

			return body.map(SpoolChange.fromApi)
		},
	})
