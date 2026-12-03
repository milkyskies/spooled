import { queryOptions } from "@tanstack/react-query"
import { Fitted } from "@/models/fitted"
import { fittedGetFitted } from "@/services/api/_generated/spooled"
import { fittedKeys } from "./fitted-keys"

export const getFittedQueryOptions = () =>
	queryOptions({
		queryKey: fittedKeys.all,
		queryFn: async () => {
			const body = await fittedGetFitted()

			return Fitted.fromApi(body)
		},
		refetchInterval: 1000 * 30,
	})
