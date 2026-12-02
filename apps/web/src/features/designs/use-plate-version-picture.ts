import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import type { PlateVersion } from "@/models/plate-version"
import { getPlateVersionPictureQueryOptions } from "@/services/api/plate/get-plate-version-picture-query-options"

export const usePlateVersionPicture = (version: PlateVersion) => {
	const picture = useQuery({
		...getPlateVersionPictureQueryOptions(version.id),
		enabled: version.hasPicture,
	})
	const blob = version.hasPicture ? picture.data : undefined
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

	return { url, failed: picture.isError && version.hasPicture }
}
