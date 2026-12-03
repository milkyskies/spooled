import { queryOptions } from "@tanstack/react-query"
import { driverFailureFromApi } from "@/models/driver-failure"
import { type StudioConnection, studioPresetsFromApi } from "@/models/studio-job"
import { studioListStudioPresets } from "@/services/api/_generated/spooled"
import { studioKeys } from "./studio-keys"

export const getStudioConnectionQueryOptions = () =>
	queryOptions({
		queryKey: studioKeys.connection(),
		queryFn: async (): Promise<StudioConnection> => {
			const response = await studioListStudioPresets()

			if (response.status === 200)
				return { kind: "connected", presets: studioPresetsFromApi(response.data) }

			if (response.status === 503) return { kind: "not-connected" }

			const failure = driverFailureFromApi(response.data.error)

			if (failure.kind === "DriverUnreachable") return { kind: "not-connected" }

			return { kind: "unreadable", failure }
		},
		// The Mac can wake or Studio can start at any time, so the screen asks again on its own.
		refetchInterval: 1000 * 30,
		staleTime: 1000 * 10,
	})
