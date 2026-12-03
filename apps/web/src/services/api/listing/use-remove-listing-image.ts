import { listingsRemoveListingImage } from "@/services/api/_generated/spooled"
import { useListingMutation } from "./use-listing-mutation"

interface RemoveListingImageVariables {
	readonly listingId: string
	readonly imageId: string
}

export const useRemoveListingImage = () =>
	useListingMutation(async (variables: RemoveListingImageVariables) => {
		const body = await listingsRemoveListingImage(variables.listingId, variables.imageId)

		return body
	})
