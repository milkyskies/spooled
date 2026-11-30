import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { designsPutDesignPicture } from "@/services/api/_generated/spooled"
import { PictureRefused } from "@/services/api/design/picture-refused"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { designKeys } from "./design-keys"

interface PutDesignPictureVariables {
	readonly slug: string
	readonly picture: Blob
}

export const usePutDesignPicture = createMutationHook<void, PutDesignPictureVariables>({
	mutationFn: async (variables) => {
		const response = await designsPutDesignPicture(variables.slug, variables.picture)

		if (response.status === 413) throw new PictureRefused("too_large")
		if (response.status === 415) throw new PictureRefused("wrong_type")

		if (response.status !== 200) {
			throw new UnexpectedResponse("PutDesignPicture", response.status, response.data)
		}
	},
	invalidateKeys: () => [designKeys.list()],
})
