import { queryOptions } from "@tanstack/react-query"
import { Nozzle } from "@/models/nozzle"
import { nozzlesListNozzles } from "@/services/api/_generated/spooled"
import { nozzleKeys } from "./nozzle-keys"

export const getNozzlesQueryOptions = () =>
	queryOptions({
		queryKey: nozzleKeys.list(),
		queryFn: async () => {
			const body = await nozzlesListNozzles()

			return body.map(Nozzle.fromApi)
		},
	})
