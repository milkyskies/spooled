import { queryOptions } from "@tanstack/react-query"
import { printJobsListPrintPhotoCounts } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { printJobKeys } from "./print-job-keys"

export const getPrintPhotoCountsQueryOptions = () =>
	queryOptions({
		queryKey: printJobKeys.photoCounts(),
		queryFn: async () => {
			const response = await printJobsListPrintPhotoCounts()

			if (response.status !== 200) {
				throw new UnexpectedResponse("ListPrintPhotoCounts", response.status, response.data)
			}

			return new Map(response.data.map((entry) => [entry.printJobId, entry.count]))
		},
	})
