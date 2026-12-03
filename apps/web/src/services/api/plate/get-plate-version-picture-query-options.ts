import { queryOptions } from "@tanstack/react-query"
import { plateVersionsGetPlateVersionPicture } from "@/services/api/_generated/spooled"
import { plateKeys } from "./plate-keys"

export const getPlateVersionPictureQueryOptions = (versionId: string) =>
	queryOptions({
		queryKey: plateKeys.versionPicture(versionId),
		queryFn: async () => {
			const body = await plateVersionsGetPlateVersionPicture(versionId)

			return body
		},
		staleTime: Number.POSITIVE_INFINITY,
	})
