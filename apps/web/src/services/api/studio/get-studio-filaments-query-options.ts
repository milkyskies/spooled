import { queryOptions } from "@tanstack/react-query"
import { filamentsListStudioFilaments } from "@/services/api/_generated/spooled"
import { studioKeys } from "./studio-keys"

export const getStudioFilamentsQueryOptions = () =>
	queryOptions({
		queryKey: studioKeys.filaments(),
		queryFn: async () => {
			const body = await filamentsListStudioFilaments()

			return body.map((entry) => entry.name)
		},
		staleTime: 1000 * 60,
	})
