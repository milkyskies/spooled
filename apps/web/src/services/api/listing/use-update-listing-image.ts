import {
	type ListingsUpdateListingImageBody,
	listingsUpdateListingImage,
} from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { useListingMutation } from "./use-listing-mutation"

interface UpdateListingImageVariables {
	readonly listingId: string
	readonly imageId: string
	readonly change: ListingsUpdateListingImageBody
}

export const useUpdateListingImage = () =>
	useListingMutation(async (variables: UpdateListingImageVariables) => {
		const response = await listingsUpdateListingImage(
			variables.listingId,
			variables.imageId,
			variables.change,
		)

		if (response.status !== 200) {
			throw new UnexpectedResponse("UpdateListingImage", response.status, response.data)
		}

		return response.data
	})
