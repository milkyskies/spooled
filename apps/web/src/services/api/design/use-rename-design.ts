import { useMutation, useQueryClient } from "@tanstack/react-query"
import { designsUpdateDesign } from "@/services/api/_generated/spooled"
import { AlreadyTaken } from "@/services/api/already-taken"
import { UnexpectedResponse } from "@/services/api/unexpected-response"

interface RenameDesignVariables {
	readonly slug: string
	readonly name?: string
	readonly newSlug?: string
}

// onRenamed runs before the cached answers are read again, because the page of the old slug stops finding its design then.
export const useRenameDesign = (onRenamed: (newSlug: string) => void) => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async ({ slug, ...changes }: RenameDesignVariables) => {
			const response = await designsUpdateDesign(slug, changes)

			if (response.status === 409) throw new AlreadyTaken()

			if (response.status !== 200) {
				throw new UnexpectedResponse("UpdateDesign", response.status, response.data)
			}

			return response.data.slug
		},
		// Plates, tasks, prints and the queue all show the slug, so every cached answer is read again.
		onSuccess: (newSlug) => {
			onRenamed(newSlug)

			return queryClient.invalidateQueries()
		},
	})
}
