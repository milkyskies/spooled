import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { designsDeleteDesignPicture } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { designKeys } from "./design-keys"

export const useDeleteDesignPicture = createMutationHook<void, string>({
	mutationFn: async (slug) => {
		const response: { status: number; data: unknown } = await designsDeleteDesignPicture(slug)

		// A picture another device already removed is gone either way.
		if (response.status === 200 || response.status === 404) return

		throw new UnexpectedResponse("DeleteDesignPicture", response.status, response.data)
	},
	invalidateKeys: () => [designKeys.list()],
})
