import { queryOptions } from "@tanstack/react-query"
import { listingsGetListingImageFile } from "@/services/api/_generated/spooled"
import { listingKeys } from "./listing-keys"

export interface ListingFileAddress {
	readonly listingId: string
	readonly imageId: string
	readonly fileId: string
}

// The bytes behind a file id never change, and every listing that shows the file shares them.
export const getListingFileQueryOptions = (address: ListingFileAddress) =>
	queryOptions({
		queryKey: listingKeys.file(address.fileId),
		queryFn: async () => {
			const body = await listingsGetListingImageFile(address.listingId, address.imageId)

			return body
		},
		staleTime: Number.POSITIVE_INFINITY,
	})
