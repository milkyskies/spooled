import { queryOptions } from "@tanstack/react-query"
import { printJobsListPrintPhotos } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { printJobKeys } from "./print-job-keys"

export const getPrintPhotosQueryOptions = (id: string) =>
	queryOptions({
		queryKey: printJobKeys.photos(id),
		queryFn: async () => {
			const response = await printJobsListPrintPhotos(id)

			if (response.status !== 200) {
				throw new UnexpectedResponse("ListPrintPhotos", response.status, response.data)
			}

			return response.data
		},
	})
