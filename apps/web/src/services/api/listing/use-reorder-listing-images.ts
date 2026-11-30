import { listingsReorderListingImages } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { useListingMutation } from "./use-listing-mutation"

interface ReorderListingImagesVariables {
	readonly listingId: string
	readonly imageIds: ReadonlyArray<string>
}

export const useReorderListingImages = () =>
	useListingMutation(async (variables: ReorderListingImagesVariables) => {
		const response = await listingsReorderListingImages(variables.listingId, {
			imageIds: [...variables.imageIds],
		})

		if (response.status !== 200) {
			throw new UnexpectedResponse("ReorderListingImages", response.status, response.data)
		}

		return response.data
	})
