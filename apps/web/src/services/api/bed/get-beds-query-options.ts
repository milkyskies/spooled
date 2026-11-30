import { queryOptions } from "@tanstack/react-query"
import { Bed } from "@/models/bed"
import { bedsListBeds } from "@/services/api/_generated/spooled"
import { bedKeys } from "./bed-keys"

export const getBedsQueryOptions = () =>
	queryOptions({
		queryKey: bedKeys.list(),
		queryFn: async () => {
			const response = await bedsListBeds()

			return response.data.map(Bed.fromApi)
		},
	})
