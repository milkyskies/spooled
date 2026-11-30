import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import {
	getListingFileQueryOptions,
	type ListingFileAddress,
} from "@/services/api/listing/get-listing-file-query-options"

export const useListingFile = (address: ListingFileAddress | undefined) => {
	const file = useQuery({
		...getListingFileQueryOptions(address ?? { listingId: "", imageId: "", fileId: "" }),
		enabled: address !== undefined,
	})
	const blob = address === undefined ? undefined : file.data
	const [url, setUrl] = useState<string>()

	useEffect(() => {
		if (!blob) return

		const objectUrl = URL.createObjectURL(blob)
		setUrl(objectUrl)

		return () => {
			URL.revokeObjectURL(objectUrl)
			setUrl(undefined)
		}
	}, [blob])

	return { blob, url, failed: file.isError && address !== undefined }
}
