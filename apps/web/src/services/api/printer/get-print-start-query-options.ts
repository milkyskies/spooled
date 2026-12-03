import { queryOptions } from "@tanstack/react-query"
import { printStartFromApi } from "@/models/print-start"
import { printerGetPrintStart } from "@/services/api/_generated/spooled"
import { printerKeys } from "./printer-keys"

const inProgress = (state: string | undefined) => state === "preparing" || state === "starting"

export const getPrintStartQueryOptions = () =>
	queryOptions({
		queryKey: printerKeys.start(),
		queryFn: async () => {
			const response = await printerGetPrintStart()

			return response.data === null ? null : printStartFromApi(response.data)
		},
		// A start settles within a minute or two, so the card asks often only while one is in progress.
		refetchInterval: (query) => (inProgress(query.state.data?.state) ? 1000 : 1000 * 10),
		staleTime: 1000,
	})
