import { queryOptions } from "@tanstack/react-query"
import { Nozzle } from "@/models/nozzle"
import { nozzlesListNozzles } from "@/services/api/_generated/spooled"
import { nozzleKeys } from "./nozzle-keys"

export const getNozzlesQueryOptions = () =>
	queryOptions({
		queryKey: nozzleKeys.list(),
		queryFn: async () => {
			const response = await nozzlesListNozzles()

			return response.data.map(Nozzle.fromApi)
		},
	})
