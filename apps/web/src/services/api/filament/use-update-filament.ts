import { useMutation, useQueryClient } from "@tanstack/react-query"
import { filamentsUpdateFilament } from "@/services/api/_generated/spooled"
import { filamentKeys } from "@/services/api/filament/filament-keys"

interface UpdateFilamentVariables {
	readonly key: string
	readonly productLine?: string
}

export const useUpdateFilament = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async ({ key, ...changes }: UpdateFilamentVariables) => {
			const body = await filamentsUpdateFilament(key, changes)

			return body
		},
		onSuccess: () => queryClient.invalidateQueries({ queryKey: filamentKeys.all }),
	})
}
