import { createMutationHook } from "@/lib/query/create-mutation-hook"
import type { JobPurpose } from "@/models/print-job"
import { queueAddQueueEntry } from "@/services/api/_generated/spooled"
import { plateKeys } from "@/services/api/plate/plate-keys"
import { queueKeys } from "./queue-keys"

interface PrintAgainVariables {
	readonly plateId: string
	readonly versionId: string
	readonly purpose: JobPurpose
}

// Adds a run pinned to the version, which the owner then starts from the queue as usual.
export const usePrintAgain = createMutationHook<void, PrintAgainVariables>({
	mutationFn: async ({ plateId, versionId, purpose }) => {
		await queueAddQueueEntry({ plateId, versionId, purpose })
	},
	invalidateKeys: () => [queueKeys.list(), plateKeys.all],
})
