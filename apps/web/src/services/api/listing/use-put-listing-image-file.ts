import { listingsPutListingImageFile } from "@/services/api/_generated/spooled"
import { useListingMutation } from "./use-listing-mutation"

interface PutListingImageFileVariables {
	readonly listingId: string
	readonly imageId: string
	readonly picture: Blob
}

export const usePutListingImageFile = () =>
	useListingMutation((variables: PutListingImageFileVariables) =>
		listingsPutListingImageFile(variables.listingId, variables.imageId, variables.picture),
	)
