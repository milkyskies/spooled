import { queryOptions } from "@tanstack/react-query"
import { Upkeep } from "@/models/upkeep"
import { upkeepGetUpkeep } from "@/services/api/_generated/spooled"
import { upkeepKeys } from "./upkeep-keys"

export const getUpkeepQueryOptions = () =>
	queryOptions({
		queryKey: upkeepKeys.all,
		queryFn: async () => {
			const response = await upkeepGetUpkeep()

			return Upkeep.fromApi(response.data)
		},
	})
