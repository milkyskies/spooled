import { createMutationHook } from "@/lib/query/create-mutation-hook"
import type { NozzlePosition } from "@/models/fitted"
import { filamentTestsRecordFilamentTest } from "@/services/api/_generated/spooled"
import { filamentKeys } from "@/services/api/filament/filament-keys"
import { queueKeys } from "@/services/api/queue/queue-keys"
import { UnexpectedResponse } from "@/services/api/unexpected-response"

interface RecordFilamentTestVariables {
	readonly filamentKey: string
	readonly position: NozzlePosition
	readonly nozzleKey: string
	readonly bedKey: string
	readonly passed: boolean
	readonly notes: string | undefined
}

export const useRecordFilamentTest = createMutationHook<void, RecordFilamentTestVariables>({
	mutationFn: async (variables) => {
		const response = await filamentTestsRecordFilamentTest({
			...variables,
			notes: variables.notes ?? null,
		})

		if (response.status !== 201) {
			throw new UnexpectedResponse("RecordFilamentTest", response.status, response.data)
		}
	},
	// The queue warns about filaments that are not tested.
	invalidateKeys: () => [filamentKeys.all, queueKeys.list()],
})
