import { queryOptions } from "@tanstack/react-query"
import { SpoolCharge } from "@/models/spool-charge"
import { printJobsListPrintJobSpoolCharges } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { printJobKeys } from "./print-job-keys"

export const getSpoolChargesQueryOptions = (id: string) =>
	queryOptions({
		queryKey: printJobKeys.spoolCharges(id),
		queryFn: async () => {
			const response = await printJobsListPrintJobSpoolCharges(encodeURIComponent(id))

			if (response.status !== 200) {
				throw new UnexpectedResponse("ListPrintJobSpoolCharges", response.status, response.data)
			}

			return response.data.map(SpoolCharge.fromApi)
		},
	})
