import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { plateVersionsPutPlateVersionPicture } from "@/services/api/_generated/spooled"
import { PictureRefused } from "@/services/api/picture-refused"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { plateKeys } from "./plate-keys"

interface PutPlateVersionPictureVariables {
	readonly plateId: string
	readonly versionId: string
	readonly picture: Blob
}

export const usePutPlateVersionPicture = createMutationHook<void, PutPlateVersionPictureVariables>({
	mutationFn: async (variables) => {
		const response = await plateVersionsPutPlateVersionPicture(
			variables.versionId,
			variables.picture,
		)

		if (response.status === 413) throw new PictureRefused("too_large")
		if (response.status === 415) throw new PictureRefused("wrong_type")

		if (response.status !== 200) {
			throw new UnexpectedResponse("PutPlateVersionPicture", response.status, response.data)
		}
	},
	invalidateKeys: (variables) => [
		plateKeys.versionsOf(variables.plateId),
		plateKeys.versionPicture(variables.versionId),
	],
})
