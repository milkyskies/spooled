import { queryOptions } from "@tanstack/react-query"
import { PrintJob } from "@/models/print-job"
import { printJobsListPrintJobs } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { printJobKeys } from "./print-job-keys"

export const getDesignPrintJobsQueryOptions = (designSlug: string) =>
	queryOptions({
		queryKey: printJobKeys.ofDesign(designSlug),
		queryFn: async () => {
			const response = await printJobsListPrintJobs({ designSlug })

			if (response.status !== 200) {
				throw new UnexpectedResponse("ListPrintJobs", response.status, response.data)
			}

			return response.data.map(PrintJob.fromApi)
		},
	})
