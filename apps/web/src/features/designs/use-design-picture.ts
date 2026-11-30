import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import type { Design } from "@/models/design"
import { getDesignPictureQueryOptions } from "@/services/api/design/get-design-picture-query-options"

export const useDesignPicture = (design: Design) => {
	const version = design.pictureUpdatedAt
	const picture = useQuery({
		...getDesignPictureQueryOptions(design.slug, version ?? ""),
		enabled: version !== undefined,
	})
	const blob = version === undefined ? undefined : picture.data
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

	return { url, failed: picture.isError && version !== undefined }
}
