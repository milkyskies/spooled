import { listingsMarkListingUpdated } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { useListingMutation } from "./use-listing-mutation"

interface MarkListingUpdatedVariables {
	readonly listingId: string
}

export const useMarkListingUpdated = () =>
	useListingMutation(async (variables: MarkListingUpdatedVariables) => {
		const response = await listingsMarkListingUpdated(variables.listingId)

		if (response.status !== 200) {
			throw new UnexpectedResponse("MarkListingUpdated", response.status, response.data)
		}

		return response.data
	})
