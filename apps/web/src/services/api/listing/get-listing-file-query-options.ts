import { queryOptions } from "@tanstack/react-query"
import { listingsGetListingImageFile } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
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
			const response = await listingsGetListingImageFile(address.listingId, address.imageId)

			if (response.status !== 200) {
				throw new UnexpectedResponse("GetListingImageFile", response.status, response.data)
			}

			return response.data
		},
		staleTime: Number.POSITIVE_INFINITY,
	})
