import { listingsReorderListingImages } from "@/services/api/_generated/spooled"
import { useListingMutation } from "./use-listing-mutation"

interface ReorderListingImagesVariables {
	readonly listingId: string
	readonly imageIds: ReadonlyArray<string>
}

export const useReorderListingImages = () =>
	useListingMutation(async (variables: ReorderListingImagesVariables) => {
		const body = await listingsReorderListingImages(variables.listingId, {
			imageIds: [...variables.imageIds],
		})

		return body
	})
