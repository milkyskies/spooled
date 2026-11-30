import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Listing } from "@/models/listing"
import type { ListingDetail } from "@/services/api/_generated/spooled"
import { designKeys } from "@/services/api/design/design-keys"
import { listingKeys } from "./listing-keys"

// Every change answers with the whole listing, so the screen shows it without waiting for the list.
export const useListingMutation = <Variables>(
	mutationFn: (variables: Variables) => Promise<ListingDetail>,
) => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn,
		onSuccess: async (detail) => {
			await queryClient.cancelQueries({ queryKey: listingKeys.list() })

			const changed = Listing.fromApi(detail)

			queryClient.setQueryData<ReadonlyArray<Listing>>(listingKeys.list(), (listings) =>
				listings?.map((listing) => (listing.id === changed.id ? changed : listing)),
			)
		},
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: listingKeys.list() })
			void queryClient.invalidateQueries({ queryKey: designKeys.costs() })
		},
	})
}
