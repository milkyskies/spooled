import { listingsCopyListingContent } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { useListingMutation } from "./use-listing-mutation"

interface CopyListingVariables {
	readonly listingId: string
	readonly fromListingId: string
}

export const useCopyListing = () =>
	useListingMutation(async (variables: CopyListingVariables) => {
		const response = await listingsCopyListingContent(variables.listingId, {
			fromListingId: variables.fromListingId,
		})

		if (response.status !== 200) {
			throw new UnexpectedResponse("CopyListingContent", response.status, response.data)
		}

		return response.data
	})
