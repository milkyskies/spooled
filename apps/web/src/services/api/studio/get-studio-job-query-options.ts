import { queryOptions } from "@tanstack/react-query"
import { studioJobFromApi } from "@/models/studio-job"
import { studioGetStudioJob } from "@/services/api/_generated/spooled"
import { studioKeys } from "./studio-keys"

export const getStudioJobQueryOptions = () =>
	queryOptions({
		queryKey: studioKeys.job(),
		queryFn: async () => {
			const response = await studioGetStudioJob()

			return response.data === null ? null : studioJobFromApi(response.data)
		},
		// A slot-set waits for the printer's report and an import for Studio's folder, so the screen asks every second only while a job runs.
		refetchInterval: (query) => (query.state.data?.state === "pending" ? 1000 : false),
		staleTime: 1000,
	})
