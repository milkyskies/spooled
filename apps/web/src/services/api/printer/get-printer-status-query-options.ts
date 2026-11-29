import { queryOptions } from "@tanstack/react-query"
import { PrinterStatus } from "@/models/printer-status"
import { printerGetPrinterStatus } from "@/services/api/_generated/spooled"
import { printerKeys } from "./printer-keys"

export const getPrinterStatusQueryOptions = () =>
	queryOptions({
		queryKey: printerKeys.status(),
		queryFn: async () => {
			const response = await printerGetPrinterStatus()

			return PrinterStatus.fromApi(response.data)
		},
		refetchInterval: 1000 * 5,
		staleTime: 1000 * 5,
	})
