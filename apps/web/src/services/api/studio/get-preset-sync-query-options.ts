import { queryOptions } from "@tanstack/react-query"
import { isSyncRunning, presetSyncFromApi } from "@/models/preset-sync"
import { studioGetPresetSyncStatus } from "@/services/api/_generated/spooled"
import { studioKeys } from "./studio-keys"

export const getPresetSyncQueryOptions = () =>
	queryOptions({
		queryKey: studioKeys.presetSync(),
		queryFn: async () => {
			const response = await studioGetPresetSyncStatus()

			return response.data === null ? null : presetSyncFromApi(response.data)
		},
		// A sync starts on the server's own triggers, so the screen keeps asking, every second while one runs.
		refetchInterval: (query) => (isSyncRunning(query.state.data) ? 1000 : 1000 * 30),
		staleTime: 1000,
	})
