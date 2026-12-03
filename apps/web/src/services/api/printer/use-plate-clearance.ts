import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { type PlateClearance, plateClearanceFromApi } from "@/models/plate-clearance"
import { printerClearPlate, printerUndoPlateClear } from "@/services/api/_generated/spooled"
import { printerKeys } from "./printer-keys"

export const useClearPlate = createMutationHook<PlateClearance>({
	mutationFn: async () => {
		const body = await printerClearPlate()

		return plateClearanceFromApi(body)
	},
	invalidateKeys: () => [printerKeys.plate()],
})

export const useUndoPlateClear = createMutationHook<PlateClearance>({
	mutationFn: async () => {
		const body = await printerUndoPlateClear()

		return plateClearanceFromApi(body)
	},
	invalidateKeys: () => [printerKeys.plate()],
})
