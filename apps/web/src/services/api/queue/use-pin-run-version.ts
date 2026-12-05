import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { queueUpdateQueueEntry } from "@/services/api/_generated/spooled"
import { queueKeys } from "./queue-keys"

interface PinRunVersionVariables {
	readonly id: string
	// Null lets the run follow the newest version again.
	readonly versionId: string | null
}

export const usePinRunVersion = createMutationHook<void, PinRunVersionVariables>({
	mutationFn: async ({ id, versionId }) => {
		await queueUpdateQueueEntry(id, { pinnedVersionId: versionId })
	},
	invalidateKeys: () => [queueKeys.list()],
})
