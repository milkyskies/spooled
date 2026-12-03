import { queryOptions } from "@tanstack/react-query"
import { printJobsGetPrintPhoto } from "@/services/api/_generated/spooled"
import { printJobKeys } from "./print-job-keys"

export const getPrintPhotoQueryOptions = (id: string, photoId: string) =>
	queryOptions({
		queryKey: printJobKeys.photo(id, photoId),
		queryFn: async () => {
			const body = await printJobsGetPrintPhoto(id, photoId)

			return body
		},
		// A photo never changes after it is stored. A removed one is gone with its id.
		staleTime: Number.POSITIVE_INFINITY,
	})
