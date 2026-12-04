import { queryOptions } from "@tanstack/react-query"
import { slicedFilesGetPlatePicture } from "@/services/api/_generated/spooled"
import { plateKeys } from "./plate-keys"

// A plate without a picture answers 404 every time, so a retry would only delay showing no picture. The answer carries an ETag, so a refetch after a minute costs a 304 until a new slice is stored.
export const getPlatePictureQueryOptions = (plateId: string) =>
	queryOptions({
		queryKey: plateKeys.picture(plateId),
		queryFn: () => slicedFilesGetPlatePicture(plateId),
		staleTime: 60_000,
		retry: false,
	})
