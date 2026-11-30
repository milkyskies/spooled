import { queryOptions } from "@tanstack/react-query"
import { Listing } from "@/models/listing"
import { listingsListListings } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { listingKeys } from "./listing-keys"

// Every listing comes with its texts, so switching between shops needs no request.
export const getListingsQueryOptions = () =>
	queryOptions({
		queryKey: listingKeys.list(),
		queryFn: async () => {
			const response = await listingsListListings()

			if (response.status !== 200) {
				throw new UnexpectedResponse("ListListings", response.status, response.data)
			}

			return response.data.map(Listing.fromApi)
		},
	})
