import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { designsPutDesignPicture } from "@/services/api/_generated/spooled"
import { designKeys } from "./design-keys"

interface PutDesignPictureVariables {
	readonly slug: string
	readonly picture: Blob
}

export const usePutDesignPicture = createMutationHook<void, PutDesignPictureVariables>({
	mutationFn: async (variables) => {
		await designsPutDesignPicture(variables.slug, variables.picture)
	},
	invalidateKeys: () => [designKeys.list()],
})
