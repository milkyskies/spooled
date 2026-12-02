import { queryOptions } from "@tanstack/react-query"
import { printerHistoryFromApi } from "@/models/printer-history"
import { printerGetPrinterHistory } from "@/services/api/_generated/spooled"
import { printerKeys } from "./printer-keys"

export const getPrinterHistoryQueryOptions = (hours: number) =>
	queryOptions({
		queryKey: printerKeys.history(hours),
		queryFn: async () => {
			const response = await printerGetPrinterHistory({ hours: String(hours) })

			return printerHistoryFromApi(response.data)
		},
		// The server stores a sample a minute, so a faster refresh shows nothing new.
		refetchInterval: 1000 * 60,
		staleTime: 1000 * 30,
	})
