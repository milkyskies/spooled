import {
	type ListingsAddListingImagesBodyImagesItem,
	listingsAddListingImages,
} from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { useListingMutation } from "./use-listing-mutation"

interface AddListingImageVariables {
	readonly listingId: string
	readonly image: ListingsAddListingImagesBodyImagesItem
}

export const useAddListingImage = () =>
	useListingMutation(async (variables: AddListingImageVariables) => {
		const response = await listingsAddListingImages(variables.listingId, {
			images: [variables.image],
		})

		if (response.status !== 201) {
			throw new UnexpectedResponse("AddListingImages", response.status, response.data)
		}

		return response.data
	})
