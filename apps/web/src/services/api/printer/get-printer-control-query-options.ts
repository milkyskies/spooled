import { queryOptions } from "@tanstack/react-query"
import { printerControlFromApi } from "@/models/printer-command"
import { printerGetPrinterControl } from "@/services/api/_generated/spooled"
import { printerKeys } from "./printer-keys"

export const getPrinterControlQueryOptions = () =>
	queryOptions({
		queryKey: printerKeys.control(),
		queryFn: async () => {
			const body = await printerGetPrinterControl()

			return printerControlFromApi(body)
		},
		// A pending command settles on the next printer report that shows it, so the card asks often only while one waits.
		refetchInterval: (query) => (query.state.data?.command?.state === "pending" ? 1000 : 1000 * 5),
		staleTime: 1000,
	})
