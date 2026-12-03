import { useState } from "react"
import { pictureProblem } from "@/features/shared/picture-problem"
import { shrinkPicture } from "@/features/shared/shrink-picture"
import { usePutListingImageFile } from "@/services/api/listing/use-put-listing-image-file"

// A shop shows its pictures large, so a picture is redrawn only when the API would refuse it.
const limits = { untouchedBytes: 5 * 1024 * 1024, longestEdge: 3000 }

export const useImageUpload = (listingId: string) => {
	const put = usePutListingImageFile()
	const [busy, setBusy] = useState(false)
	const [problem, setProblem] = useState<string>()

	const upload = async (imageId: string, file: File) => {
		setProblem(undefined)
		setBusy(true)

		await shrinkPicture(file, limits)
			.then((picture) => put.mutateAsync({ listingId, imageId, picture }))
			.catch((error: unknown) => setProblem(pictureProblem(error, 5)))
			.finally(() => setBusy(false))
	}

	return { busy, problem, upload }
}
