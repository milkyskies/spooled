import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import type { PictureFile } from "@/features/shared/viewer-picture"

export const usePictureUrl = (file: PictureFile, enabled = true) => {
	const query = useQuery({
		queryKey: file.queryKey,
		queryFn: file.load,
		staleTime: Number.POSITIVE_INFINITY,
		enabled,
	})
	const blob = enabled ? query.data : undefined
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

	return { blob, url, failed: enabled && query.isError }
}
