import { queryOptions } from "@tanstack/react-query"
import { Filament } from "@/models/filament"
import { filamentsListFilaments } from "@/services/api/_generated/spooled"
import { filamentKeys } from "./filament-keys"

export const getFilamentsQueryOptions = () =>
	queryOptions({
		queryKey: filamentKeys.list(),
		queryFn: async () => {
			const body = await filamentsListFilaments()

			return body.map(Filament.fromApi)
		},
		staleTime: 1000 * 60,
	})
