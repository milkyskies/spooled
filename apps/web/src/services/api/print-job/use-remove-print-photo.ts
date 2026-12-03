import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { printJobsRemovePrintPhoto } from "@/services/api/_generated/spooled"
import { goneWhenMissing } from "@/services/api/api-failure"
import { printJobKeys } from "./print-job-keys"

interface RemovePrintPhotoVariables {
	readonly id: string
	readonly photoId: string
}

export const useRemovePrintPhoto = createMutationHook<void, RemovePrintPhotoVariables>({
	mutationFn: (variables) =>
		goneWhenMissing(printJobsRemovePrintPhoto(variables.id, variables.photoId)),
	invalidateKeys: (variables) => [printJobKeys.photos(variables.id), printJobKeys.photoCounts()],
})
