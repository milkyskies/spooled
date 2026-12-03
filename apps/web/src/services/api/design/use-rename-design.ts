import { useMutation, useQueryClient } from "@tanstack/react-query"
import { designsUpdateDesign } from "@/services/api/_generated/spooled"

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
			const renamed = await designsUpdateDesign(slug, changes)

			return renamed.slug
		},
		// Plates, tasks, prints and the queue all show the slug, so every cached answer is read again.
		onSuccess: (newSlug) => {
			onRenamed(newSlug)

			return queryClient.invalidateQueries()
		},
	})
}
