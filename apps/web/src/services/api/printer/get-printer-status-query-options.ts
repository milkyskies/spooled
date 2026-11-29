import { queryOptions } from "@tanstack/react-query"
import { PrinterStatus, type PrinterStatusApi } from "@/models/printer-status"
import { apiFetch } from "@/services/api/api-fetch"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { printerKeys } from "./printer-keys"

export const getPrinterStatusQueryOptions = () =>
	queryOptions({
		queryKey: printerKeys.status(),
		queryFn: async () => {
			const response = await apiFetch<{ status: number; data: PrinterStatusApi }>(
				"/api/printer/status",
				{ method: "GET" },
			)

			if (response.status !== 200) {
				throw new UnexpectedResponse("GetPrinterStatus", response.status, response.data)
			}

			return PrinterStatus.fromApi(response.data)
		},
		refetchInterval: 1000 * 5,
		staleTime: 1000 * 5,
	})
