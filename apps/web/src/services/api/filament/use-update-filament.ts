import { useMutation, useQueryClient } from "@tanstack/react-query"
import { filamentsUpdateFilament } from "@/services/api/_generated/spooled"
import { filamentKeys } from "@/services/api/filament/filament-keys"
import { UnexpectedResponse } from "@/services/api/unexpected-response"

interface UpdateFilamentVariables {
	readonly key: string
	readonly productLine?: string
}

export const useUpdateFilament = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async ({ key, ...changes }: UpdateFilamentVariables) => {
			const response = await filamentsUpdateFilament(key, changes)

			if (response.status !== 200) {
				throw new UnexpectedResponse("UpdateFilament", response.status, response.data)
			}

			return response.data
		},
		onSuccess: () => queryClient.invalidateQueries({ queryKey: filamentKeys.all }),
	})
}
