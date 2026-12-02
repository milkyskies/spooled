import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { printJobsRemovePrintPhoto } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { printJobKeys } from "./print-job-keys"

interface RemovePrintPhotoVariables {
	readonly id: string
	readonly photoId: string
}

export const useRemovePrintPhoto = createMutationHook<void, RemovePrintPhotoVariables>({
	mutationFn: async (variables) => {
		const response: { status: number; data: unknown } = await printJobsRemovePrintPhoto(
			variables.id,
			variables.photoId,
		)

		// A photo another phone already removed is gone either way.
		if (response.status === 204 || response.status === 404) return

		throw new UnexpectedResponse("RemovePrintPhoto", response.status, response.data)
	},
	invalidateKeys: (variables) => [printJobKeys.photos(variables.id), printJobKeys.photoCounts()],
})
