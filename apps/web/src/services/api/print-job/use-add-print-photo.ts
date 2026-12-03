import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { printJobsAddPrintPhoto } from "@/services/api/_generated/spooled"
import { printJobKeys } from "./print-job-keys"

interface AddPrintPhotoVariables {
	readonly id: string
	readonly photo: Blob
}

export const useAddPrintPhoto = createMutationHook<void, AddPrintPhotoVariables>({
	mutationFn: async (variables) => {
		await printJobsAddPrintPhoto(variables.id, variables.photo)
	},
	invalidateKeys: (variables) => [printJobKeys.photos(variables.id), printJobKeys.photoCounts()],
})
