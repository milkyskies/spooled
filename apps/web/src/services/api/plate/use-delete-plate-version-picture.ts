import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { plateVersionsDeletePlateVersionPicture } from "@/services/api/_generated/spooled"
import { goneWhenMissing } from "@/services/api/api-failure"
import { plateKeys } from "./plate-keys"

interface DeletePlateVersionPictureVariables {
	readonly plateId: string
	readonly versionId: string
}

export const useDeletePlateVersionPicture = createMutationHook<
	void,
	DeletePlateVersionPictureVariables
>({
	mutationFn: (variables) =>
		goneWhenMissing(plateVersionsDeletePlateVersionPicture(variables.versionId)),
	invalidateKeys: (variables) => [
		plateKeys.versionsOf(variables.plateId),
		plateKeys.versionPicture(variables.versionId),
	],
})
