import { listingsMarkListingUpdated } from "@/services/api/_generated/spooled"
import { useListingMutation } from "./use-listing-mutation"

interface MarkListingUpdatedVariables {
	readonly listingId: string
}

export const useMarkListingUpdated = () =>
	useListingMutation(async (variables: MarkListingUpdatedVariables) => {
		const body = await listingsMarkListingUpdated(variables.listingId)

		return body
	})
