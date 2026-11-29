import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { printerSlotsLoadSpool } from "@/services/api/_generated/spooled"
import { spoolKeys } from "@/services/api/spool/spool-keys"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { printerSlotKeys } from "./printer-slot-keys"

interface LoadSpoolVariables {
	readonly slot: string
	readonly spoolId: string
}

export const useLoadSpool = createMutationHook<void, LoadSpoolVariables>({
	mutationFn: async (variables) => {
		const response = await printerSlotsLoadSpool(variables.slot, { spoolId: variables.spoolId })

		if (response.status !== 200) {
			throw new UnexpectedResponse("LoadSpool", response.status, response.data)
		}
	},
	invalidateKeys: () => [printerSlotKeys.list(), spoolKeys.all],
})
