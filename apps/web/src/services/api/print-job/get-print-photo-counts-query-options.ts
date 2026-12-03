import { queryOptions } from "@tanstack/react-query"
import { printJobsListPrintPhotoCounts } from "@/services/api/_generated/spooled"
import { printJobKeys } from "./print-job-keys"

export const getPrintPhotoCountsQueryOptions = () =>
	queryOptions({
		queryKey: printJobKeys.photoCounts(),
		queryFn: async () => {
			const body = await printJobsListPrintPhotoCounts()

			return new Map(body.map((entry) => [entry.printJobId, entry.count]))
		},
	})
