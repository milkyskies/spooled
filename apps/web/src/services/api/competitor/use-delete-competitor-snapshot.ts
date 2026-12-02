import { useMutation, useQueryClient } from "@tanstack/react-query"
import { competitorsDeleteCompetitorSnapshot } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { competitorKeys } from "./competitor-keys"

interface DeleteCompetitorSnapshotVariables {
	readonly id: string
	readonly listingId: string
}

export const useDeleteCompetitorSnapshot = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (variables: DeleteCompetitorSnapshotVariables) => {
			const response = await competitorsDeleteCompetitorSnapshot(variables.id)

			if (response.status !== 200) {
				throw new UnexpectedResponse("DeleteCompetitorSnapshot", response.status, response.data)
			}

			return response.data
		},
		onSettled: (_data, _error, variables) =>
			queryClient.invalidateQueries({ queryKey: competitorKeys.ofListing(variables.listingId) }),
	})
}
