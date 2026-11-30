import {
	type ListingsUpdateListingBody,
	listingsUpdateListing,
} from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { ListingNotReady } from "./listing-not-ready"
import { useListingMutation } from "./use-listing-mutation"

interface UpdateListingVariables {
	readonly listingId: string
	readonly change: ListingsUpdateListingBody
}

export const useUpdateListing = () =>
	useListingMutation(async (variables: UpdateListingVariables) => {
		const response = await listingsUpdateListing(variables.listingId, variables.change)

		if (response.status === 422) {
			throw new ListingNotReady(response.data.findings.map((finding) => finding.message))
		}

		if (response.status !== 200) {
			throw new UnexpectedResponse("UpdateListing", response.status, response.data)
		}

		return response.data
	})
