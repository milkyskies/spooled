import { queryOptions } from "@tanstack/react-query"
import { printJobsGetPrintPhoto } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { printJobKeys } from "./print-job-keys"

export const getPrintPhotoQueryOptions = (id: string, photoId: string) =>
	queryOptions({
		queryKey: printJobKeys.photo(id, photoId),
		queryFn: async () => {
			const response = await printJobsGetPrintPhoto(id, photoId)

			if (response.status !== 200) {
				throw new UnexpectedResponse("GetPrintPhoto", response.status, response.data)
			}

			return response.data
		},
		// A photo never changes after it is stored. A removed one is gone with its id.
		staleTime: Number.POSITIVE_INFINITY,
	})
