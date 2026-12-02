import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { printJobsAddPrintPhoto } from "@/services/api/_generated/spooled"
import { PictureRefused } from "@/services/api/picture-refused"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { printJobKeys } from "./print-job-keys"
import { PrintPhotoLimitReached } from "./print-photo-limit-reached"

interface AddPrintPhotoVariables {
	readonly id: string
	readonly photo: Blob
}

export const useAddPrintPhoto = createMutationHook<void, AddPrintPhotoVariables>({
	mutationFn: async (variables) => {
		const response = await printJobsAddPrintPhoto(variables.id, variables.photo)

		if (response.status === 201) return
		if (response.status === 409) throw new PrintPhotoLimitReached()
		if (response.status === 413) throw new PictureRefused("too_large")
		if (response.status === 415) throw new PictureRefused("wrong_type")

		throw new UnexpectedResponse("AddPrintPhoto", response.status, response.data)
	},
	invalidateKeys: (variables) => [printJobKeys.photos(variables.id), printJobKeys.photoCounts()],
})
