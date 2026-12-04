import { queryOptions } from "@tanstack/react-query"
import { studioJobFromApi } from "@/models/studio-job"
import { studioListStudioSlotWrites } from "@/services/api/_generated/spooled"
import { studioKeys } from "./studio-keys"

export const getStudioSlotWritesQueryOptions = () =>
	queryOptions({
		queryKey: studioKeys.slotWrites(),
		queryFn: async () => (await studioListStudioSlotWrites()).map(studioJobFromApi),
		// A write waits up to 20 seconds for the printer's report of the slot, so the screen asks every second only while one does.
		refetchInterval: (query) =>
			query.state.data?.some(({ state }) => state === "pending") === true ? 1000 : false,
		staleTime: 1000,
	})
