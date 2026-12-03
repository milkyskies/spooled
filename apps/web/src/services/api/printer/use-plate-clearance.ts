import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { type PlateClearance, plateClearanceFromApi } from "@/models/plate-clearance"
import { printerClearPlate, printerUndoPlateClear } from "@/services/api/_generated/spooled"
import { printerKeys } from "./printer-keys"

export const useClearPlate = createMutationHook<PlateClearance>({
	mutationFn: async () => {
		const response = await printerClearPlate()

		return plateClearanceFromApi(response.data)
	},
	invalidateKeys: () => [printerKeys.plate()],
})

export const useUndoPlateClear = createMutationHook<PlateClearance>({
	mutationFn: async () => {
		const response = await printerUndoPlateClear()

		if (response.status !== 200) throw new Error("The plate is not marked cleared")

		return plateClearanceFromApi(response.data)
	},
	invalidateKeys: () => [printerKeys.plate()],
})
