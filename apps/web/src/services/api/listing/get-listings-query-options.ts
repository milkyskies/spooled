import { queryOptions } from "@tanstack/react-query"
import { Listing } from "@/models/listing"
import { listingsListListings } from "@/services/api/_generated/spooled"
import { listingKeys } from "./listing-keys"

// Every listing comes with its texts, so switching between shops needs no request.
export const getListingsQueryOptions = () =>
	queryOptions({
		queryKey: listingKeys.list(),
		queryFn: async () => {
			const body = await listingsListListings()

			return body.map(Listing.fromApi)
		},
	})
