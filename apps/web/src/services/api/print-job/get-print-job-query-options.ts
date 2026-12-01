import { queryOptions } from "@tanstack/react-query"
import { Option } from "effect"
import { PrintJob } from "@/models/print-job"
import { printJobsGetPrintJob } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { printJobKeys } from "./print-job-keys"

export const getPrintJobQueryOptions = (id: string) =>
	queryOptions({
		queryKey: printJobKeys.one(id),
		queryFn: async () => {
			const response = await printJobsGetPrintJob(encodeURIComponent(id))

			if (response.status === 200) return Option.some(PrintJob.fromApi(response.data))

			// The API answers 400 to an id that is not a UUID, which its OpenAPI file leaves out.
			const status: number = response.status

			if (status === 400 || status === 404) return Option.none()

			throw new UnexpectedResponse("GetPrintJob", status, response.data)
		},
	})
