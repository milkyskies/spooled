import {
	type ListingsUpdateListingBody,
	listingsUpdateListing,
} from "@/services/api/_generated/spooled"
import { useListingMutation } from "./use-listing-mutation"

interface UpdateListingVariables {
	readonly listingId: string
	readonly change: ListingsUpdateListingBody
}

export const useUpdateListing = () =>
	useListingMutation((variables: UpdateListingVariables) =>
		listingsUpdateListing(variables.listingId, variables.change),
	)
