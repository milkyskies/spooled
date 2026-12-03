import {
	type ListingsUpdateListingImageBody,
	listingsUpdateListingImage,
} from "@/services/api/_generated/spooled"
import { useListingMutation } from "./use-listing-mutation"

interface UpdateListingImageVariables {
	readonly listingId: string
	readonly imageId: string
	readonly change: ListingsUpdateListingImageBody
}

export const useUpdateListingImage = () =>
	useListingMutation(async (variables: UpdateListingImageVariables) => {
		const body = await listingsUpdateListingImage(
			variables.listingId,
			variables.imageId,
			variables.change,
		)

		return body
	})
