import { createMutationHook } from "@/lib/query/create-mutation-hook"
import {
	type SpoolsUpdateReorderSettingsBody,
	spoolsUpdateReorderSettings,
} from "@/services/api/_generated/spooled"
import { spoolKeys } from "./spool-keys"

export const useUpdateReorderSettings = createMutationHook<void, SpoolsUpdateReorderSettingsBody>({
	mutationFn: async (changes) => {
		await spoolsUpdateReorderSettings(changes)
	},
	invalidateKeys: () => [spoolKeys.reorder()],
})
