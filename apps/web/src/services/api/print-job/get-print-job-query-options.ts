import { queryOptions } from "@tanstack/react-query"
import { Option } from "effect"
import { PrintJob } from "@/models/print-job"
import { printJobsGetPrintJob } from "@/services/api/_generated/spooled"
import { absentWhenMissing } from "@/services/api/api-failure"
import { printJobKeys } from "./print-job-keys"

export const getPrintJobQueryOptions = (id: string) =>
	queryOptions({
		queryKey: printJobKeys.one(id),
		queryFn: async () =>
			Option.map(
				await absentWhenMissing(printJobsGetPrintJob(encodeURIComponent(id))),
				PrintJob.fromApi,
			),
	})
