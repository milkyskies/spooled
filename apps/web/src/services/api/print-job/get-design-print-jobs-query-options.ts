import { queryOptions } from "@tanstack/react-query"
import { PrintJob } from "@/models/print-job"
import { printJobsListPrintJobs } from "@/services/api/_generated/spooled"
import { printJobKeys } from "./print-job-keys"

export const getDesignPrintJobsQueryOptions = (designSlug: string) =>
	queryOptions({
		queryKey: printJobKeys.ofDesign(designSlug),
		queryFn: async () => {
			const body = await printJobsListPrintJobs({ designSlug })

			return body.map(PrintJob.fromApi)
		},
	})
