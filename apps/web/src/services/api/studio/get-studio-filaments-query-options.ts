import { queryOptions } from "@tanstack/react-query"
import { filamentsListStudioFilaments } from "@/services/api/_generated/spooled"
import { studioKeys } from "./studio-keys"

export const getStudioFilamentsQueryOptions = () =>
	queryOptions({
		queryKey: studioKeys.filaments(),
		queryFn: async () => {
			const response = await filamentsListStudioFilaments()

			if (response.status !== 200) throw new Error("spooled could not list its studio filaments")

			return response.data.map((entry) => entry.name)
		},
		staleTime: 1000 * 60,
	})
