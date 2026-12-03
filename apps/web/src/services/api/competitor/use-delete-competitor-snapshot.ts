import { useMutation, useQueryClient } from "@tanstack/react-query"
import { competitorsDeleteCompetitorSnapshot } from "@/services/api/_generated/spooled"
import { competitorKeys } from "./competitor-keys"

interface DeleteCompetitorSnapshotVariables {
	readonly id: string
	readonly listingId: string
}

export const useDeleteCompetitorSnapshot = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (variables: DeleteCompetitorSnapshotVariables) => {
			const body = await competitorsDeleteCompetitorSnapshot(variables.id)

			return body
		},
		onSettled: (_data, _error, variables) =>
			queryClient.invalidateQueries({ queryKey: competitorKeys.ofListing(variables.listingId) }),
	})
}
