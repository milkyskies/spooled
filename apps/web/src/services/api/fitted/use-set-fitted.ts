import { createMutationHook } from "@/lib/query/create-mutation-hook"
import type { FittedPosition } from "@/models/fitted"
import { fittedSetFitted } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { keysChangedByParts } from "./keys-changed-by-parts"

interface SetFittedVariables {
	readonly position: FittedPosition
	readonly key: string | undefined
}

export const useSetFitted = createMutationHook<void, SetFittedVariables>({
	mutationFn: async (variables) => {
		const response = await fittedSetFitted(variables.position, { key: variables.key ?? null })

		if (response.status !== 200) {
			throw new UnexpectedResponse("SetFitted", response.status, response.data)
		}
	},
	invalidateKeys: keysChangedByParts,
})
