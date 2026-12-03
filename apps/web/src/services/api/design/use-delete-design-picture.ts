import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { designsDeleteDesignPicture } from "@/services/api/_generated/spooled"
import { goneWhenMissing } from "@/services/api/api-failure"
import { designKeys } from "./design-keys"

export const useDeleteDesignPicture = createMutationHook<void, string>({
	mutationFn: (slug) => goneWhenMissing(designsDeleteDesignPicture(slug)),
	invalidateKeys: () => [designKeys.list()],
})
