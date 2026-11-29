import { queryOptions } from "@tanstack/react-query"
import { PrinterSlot } from "@/models/printer-slot"
import { printerSlotsListSlots } from "@/services/api/_generated/spooled"
import { printerSlotKeys } from "./printer-slot-keys"

export const getPrinterSlotsQueryOptions = () =>
	queryOptions({
		queryKey: printerSlotKeys.list(),
		queryFn: async () => {
			const response = await printerSlotsListSlots()

			return response.data.map(PrinterSlot.fromApi)
		},
		refetchInterval: 1000 * 30,
	})
