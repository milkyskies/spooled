import { queryOptions } from "@tanstack/react-query"
import { SlotMismatch } from "@/models/slot-mismatch"
import { printerSlotsGetSlotMismatches } from "@/services/api/_generated/spooled"
import { printerSlotKeys } from "./printer-slot-keys"

export const getSlotMismatchesQueryOptions = () =>
	queryOptions({
		queryKey: printerSlotKeys.mismatches(),
		queryFn: async () => {
			const response = await printerSlotsGetSlotMismatches()

			return response.data.map(SlotMismatch.fromApi)
		},
		refetchInterval: 1000 * 30,
	})
