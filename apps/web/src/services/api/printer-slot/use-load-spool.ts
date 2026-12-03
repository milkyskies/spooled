import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { printerSlotsLoadSpool } from "@/services/api/_generated/spooled"
import { spoolKeys } from "@/services/api/spool/spool-keys"
import { printerSlotKeys } from "./printer-slot-keys"

interface LoadSpoolVariables {
	readonly slot: string
	readonly spoolId: string
}

export const useLoadSpool = createMutationHook<void, LoadSpoolVariables>({
	mutationFn: async (variables) => {
		await printerSlotsLoadSpool(variables.slot, { spoolId: variables.spoolId })
	},
	invalidateKeys: () => [printerSlotKeys.list(), spoolKeys.all],
})
