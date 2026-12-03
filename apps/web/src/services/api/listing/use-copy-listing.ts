import { listingsCopyListingContent } from "@/services/api/_generated/spooled"
import { useListingMutation } from "./use-listing-mutation"

interface CopyListingVariables {
	readonly listingId: string
	readonly fromListingId: string
}

export const useCopyListing = () =>
	useListingMutation(async (variables: CopyListingVariables) => {
		const body = await listingsCopyListingContent(variables.listingId, {
			fromListingId: variables.fromListingId,
		})

		return body
	})
