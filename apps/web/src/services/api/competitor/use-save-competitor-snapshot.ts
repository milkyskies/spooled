import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
	type CompetitorsSaveCompetitorSnapshotBody,
	competitorsSaveCompetitorSnapshot,
} from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { competitorKeys } from "./competitor-keys"

interface SaveCompetitorSnapshotVariables {
	readonly listingId: string
	readonly snapshot: CompetitorsSaveCompetitorSnapshotBody
}

export const useSaveCompetitorSnapshot = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (variables: SaveCompetitorSnapshotVariables) => {
			const response = await competitorsSaveCompetitorSnapshot(
				variables.listingId,
				variables.snapshot,
			)

			if (response.status !== 200) {
				throw new UnexpectedResponse("SaveCompetitorSnapshot", response.status, response.data)
			}

			return response.data
		},
		onSettled: (_data, _error, variables) =>
			queryClient.invalidateQueries({ queryKey: competitorKeys.ofListing(variables.listingId) }),
	})
}
