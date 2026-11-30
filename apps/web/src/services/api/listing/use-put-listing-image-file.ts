import { listingsPutListingImageFile } from "@/services/api/_generated/spooled"
import { PictureRefused } from "@/services/api/picture-refused"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { useListingMutation } from "./use-listing-mutation"

interface PutListingImageFileVariables {
	readonly listingId: string
	readonly imageId: string
	readonly picture: Blob
}

export const usePutListingImageFile = () =>
	useListingMutation(async (variables: PutListingImageFileVariables) => {
		const response = await listingsPutListingImageFile(
			variables.listingId,
			variables.imageId,
			variables.picture,
		)

		if (response.status === 413) throw new PictureRefused("too_large")
		if (response.status === 415) throw new PictureRefused("wrong_type")

		if (response.status !== 200) {
			throw new UnexpectedResponse("PutListingImageFile", response.status, response.data)
		}

		return response.data
	})
