import { queryOptions } from "@tanstack/react-query"
import { PrintJob } from "@/models/print-job"
import { printJobsListPrintJobs } from "@/services/api/_generated/spooled"
import { printJobKeys } from "./print-job-keys"

export const getPrintJobsQueryOptions = () =>
	queryOptions({
		queryKey: printJobKeys.list(),
		queryFn: async () => {
			const body = await printJobsListPrintJobs()

			return body.map(PrintJob.fromApi)
		},
	})
