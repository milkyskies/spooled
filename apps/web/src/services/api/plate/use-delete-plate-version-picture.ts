import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { plateVersionsDeletePlateVersionPicture } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { plateKeys } from "./plate-keys"

interface DeletePlateVersionPictureVariables {
	readonly plateId: string
	readonly versionId: string
}

export const useDeletePlateVersionPicture = createMutationHook<
	void,
	DeletePlateVersionPictureVariables
>({
	mutationFn: async (variables) => {
		const response: { status: number; data: unknown } =
			await plateVersionsDeletePlateVersionPicture(variables.versionId)

		// A picture another device already removed is gone either way.
		if (response.status === 200 || response.status === 404) return

		throw new UnexpectedResponse("DeletePlateVersionPicture", response.status, response.data)
	},
	invalidateKeys: (variables) => [
		plateKeys.versionsOf(variables.plateId),
		plateKeys.versionPicture(variables.versionId),
	],
})
