import { queryOptions } from "@tanstack/react-query"
import { plateVersionsGetPlateVersionPicture } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { plateKeys } from "./plate-keys"

export const getPlateVersionPictureQueryOptions = (versionId: string) =>
	queryOptions({
		queryKey: plateKeys.versionPicture(versionId),
		queryFn: async () => {
			const response = await plateVersionsGetPlateVersionPicture(versionId)

			if (response.status !== 200) {
				throw new UnexpectedResponse("GetPlateVersionPicture", response.status, response.data)
			}

			return response.data
		},
		staleTime: Number.POSITIVE_INFINITY,
	})
