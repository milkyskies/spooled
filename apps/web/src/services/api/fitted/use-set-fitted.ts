import { createMutationHook } from "@/lib/query/create-mutation-hook"
import type { FittedPosition } from "@/models/fitted"
import { fittedSetFitted } from "@/services/api/_generated/spooled"
import { bedKeys } from "@/services/api/bed/bed-keys"
import { nozzleKeys } from "@/services/api/nozzle/nozzle-keys"
import { plateKeys } from "@/services/api/plate/plate-keys"
import { queueKeys } from "@/services/api/queue/queue-keys"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { fittedKeys } from "./fitted-keys"

interface SetFittedVariables {
	readonly position: FittedPosition
	readonly key: string | undefined
	readonly remember?: boolean
}

export const useSetFitted = createMutationHook<void, SetFittedVariables>({
	mutationFn: async (variables) => {
		const response = await fittedSetFitted(variables.position, {
			key: variables.key ?? null,
			...(variables.remember ? { remember: true } : {}),
		})

		if (response.status !== 200) {
			throw new UnexpectedResponse("SetFitted", response.status, response.data)
		}
	},
	// Whether a plate is ready depends on what is fitted, and remembering writes onto the item.
	invalidateKeys: () => [
		fittedKeys.all,
		queueKeys.list(),
		plateKeys.all,
		nozzleKeys.all,
		bedKeys.all,
	],
})
