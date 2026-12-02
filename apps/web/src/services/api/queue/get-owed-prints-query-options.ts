import { queryOptions } from "@tanstack/react-query"
import { owedPrintsFromApi } from "@/models/owed-prints"
import { queueListOwedPrints } from "@/services/api/_generated/spooled"
import { queueKeys } from "./queue-keys"

export const getOwedPrintsQueryOptions = () =>
	queryOptions({
		queryKey: queueKeys.owed(),
		queryFn: async () => {
			const response = await queueListOwedPrints()

			return owedPrintsFromApi(response.data)
		},
		refetchInterval: 1000 * 30,
	})
