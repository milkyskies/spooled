import { queryOptions } from "@tanstack/react-query"
import { SpoolCharge } from "@/models/spool-charge"
import { printJobsListPrintJobSpoolCharges } from "@/services/api/_generated/spooled"
import { printJobKeys } from "./print-job-keys"

export const getSpoolChargesQueryOptions = (id: string) =>
	queryOptions({
		queryKey: printJobKeys.spoolCharges(id),
		queryFn: async () => {
			const body = await printJobsListPrintJobSpoolCharges(encodeURIComponent(id))

			return body.map(SpoolCharge.fromApi)
		},
	})
