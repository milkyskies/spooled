import { listingsRemoveListingImage } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { useListingMutation } from "./use-listing-mutation"

interface RemoveListingImageVariables {
	readonly listingId: string
	readonly imageId: string
}

export const useRemoveListingImage = () =>
	useListingMutation(async (variables: RemoveListingImageVariables) => {
		const response = await listingsRemoveListingImage(variables.listingId, variables.imageId)

		if (response.status !== 200) {
			throw new UnexpectedResponse("RemoveListingImage", response.status, response.data)
		}

		return response.data
	})
