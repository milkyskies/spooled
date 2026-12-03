import {
	type ListingsAddListingImagesBodyImagesItem,
	listingsAddListingImages,
} from "@/services/api/_generated/spooled"
import { useListingMutation } from "./use-listing-mutation"

interface AddListingImageVariables {
	readonly listingId: string
	readonly image: ListingsAddListingImagesBodyImagesItem
}

export const useAddListingImage = () =>
	useListingMutation(async (variables: AddListingImageVariables) => {
		const body = await listingsAddListingImages(variables.listingId, {
			images: [variables.image],
		})

		return body
	})
