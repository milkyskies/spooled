import { createMutationHook } from "@/lib/query/create-mutation-hook"
import {
	type SpoolsUpdateReorderSettingsBody,
	spoolsUpdateReorderSettings,
} from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { spoolKeys } from "./spool-keys"

export const useUpdateReorderSettings = createMutationHook<void, SpoolsUpdateReorderSettingsBody>({
	mutationFn: async (changes) => {
		const response = await spoolsUpdateReorderSettings(changes)

		if (response.status !== 200) {
			throw new UnexpectedResponse("UpdateReorderSettings", response.status, response.data)
		}
	},
	invalidateKeys: () => [spoolKeys.reorder()],
})
