import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { getPrintPhotoQueryOptions } from "@/services/api/print-job/get-print-photo-query-options"

export const usePrintPhotoUrl = (id: string, photoId: string) => {
	const photo = useQuery(getPrintPhotoQueryOptions(id, photoId))
	const blob = photo.data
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

	return { url, failed: photo.isError }
}
