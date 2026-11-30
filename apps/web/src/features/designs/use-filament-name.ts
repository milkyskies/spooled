import { useSuspenseQuery } from "@tanstack/react-query"
import type { FilamentName } from "@/features/designs/cost-wording"
import { getFilamentsQueryOptions } from "@/services/api/filament/get-filaments-query-options"

export const useFilamentName = (): FilamentName => {
	const { data: filaments } = useSuspenseQuery(getFilamentsQueryOptions())

	return (filamentKey) =>
		filaments.find((filament) => filament.key === filamentKey)?.name ?? filamentKey
}
