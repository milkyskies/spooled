import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { printerSlotsLoadSpool } from "@/services/api/_generated/spooled"
import { spoolKeys } from "@/services/api/spool/spool-keys"
import { studioKeys } from "@/services/api/studio/studio-keys"
import { printerSlotKeys } from "./printer-slot-keys"

interface LoadSpoolVariables {
	readonly slot: string
	readonly spoolId: string
}

export const useLoadSpool = createMutationHook<void, LoadSpoolVariables>({
	mutationFn: async (variables) => {
		await printerSlotsLoadSpool(variables.slot, { spoolId: variables.spoolId })
	},
	// spooled starts setting the slot on the printer before it answers, so the slot writes show Setting at once.
	invalidateKeys: () => [printerSlotKeys.list(), spoolKeys.all, studioKeys.all],
})
