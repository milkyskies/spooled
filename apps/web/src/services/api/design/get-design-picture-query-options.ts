import { queryOptions } from "@tanstack/react-query"
import { designsGetDesignPicture } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { designKeys } from "./design-keys"

export const getDesignPictureQueryOptions = (slug: string, pictureUpdatedAt: string) =>
	queryOptions({
		queryKey: designKeys.picture(slug, pictureUpdatedAt),
		queryFn: async () => {
			const response = await designsGetDesignPicture(slug)

			if (response.status !== 200) {
				throw new UnexpectedResponse("GetDesignPicture", response.status, response.data)
			}

			return response.data
		},
		staleTime: Number.POSITIVE_INFINITY,
	})
