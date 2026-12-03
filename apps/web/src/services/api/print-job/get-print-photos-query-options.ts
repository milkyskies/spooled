import { queryOptions } from "@tanstack/react-query"
import { printJobsListPrintPhotos } from "@/services/api/_generated/spooled"
import { printJobKeys } from "./print-job-keys"

export const getPrintPhotosQueryOptions = (id: string) =>
	queryOptions({
		queryKey: printJobKeys.photos(id),
		queryFn: async () => {
			const body = await printJobsListPrintPhotos(id)

			return body
		},
	})
