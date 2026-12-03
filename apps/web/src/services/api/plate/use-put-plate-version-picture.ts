import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { plateVersionsPutPlateVersionPicture } from "@/services/api/_generated/spooled"
import { plateKeys } from "./plate-keys"

interface PutPlateVersionPictureVariables {
	readonly plateId: string
	readonly versionId: string
	readonly picture: Blob
}

export const usePutPlateVersionPicture = createMutationHook<void, PutPlateVersionPictureVariables>({
	mutationFn: async (variables) => {
		await plateVersionsPutPlateVersionPicture(variables.versionId, variables.picture)
	},
	invalidateKeys: (variables) => [
		plateKeys.versionsOf(variables.plateId),
		plateKeys.versionPicture(variables.versionId),
	],
})
