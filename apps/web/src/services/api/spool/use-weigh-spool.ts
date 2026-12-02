import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { spoolsAdjustSpool } from "@/services/api/_generated/spooled"
import { printerSlotKeys } from "@/services/api/printer-slot/printer-slot-keys"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { spoolKeys } from "./spool-keys"

interface WeighSpoolVariables {
	readonly id: string
	readonly remainingGrams: number
}

export const useWeighSpool = createMutationHook<void, WeighSpoolVariables>({
	mutationFn: async ({ id, remainingGrams }) => {
		const response = await spoolsAdjustSpool(encodeURIComponent(id), {
			remainingGrams,
			weighed: true,
		})

		if (response.status !== 200) {
			throw new UnexpectedResponse("AdjustSpool", response.status, response.data)
		}
	},
	// The strip of slots shows the grams left in each slot.
	invalidateKeys: () => [spoolKeys.all, printerSlotKeys.all],
})
