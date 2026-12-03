import { queryOptions } from "@tanstack/react-query"
import { designsGetDesignPicture } from "@/services/api/_generated/spooled"
import { designKeys } from "./design-keys"

export const getDesignPictureQueryOptions = (slug: string, pictureUpdatedAt: string) =>
	queryOptions({
		queryKey: designKeys.picture(slug, pictureUpdatedAt),
		queryFn: async () => {
			const body = await designsGetDesignPicture(slug)

			return body
		},
		staleTime: Number.POSITIVE_INFINITY,
	})
