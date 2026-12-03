import { queryOptions } from "@tanstack/react-query"
import { type StudioConnection, studioPresetsFromApi } from "@/models/studio-job"
import { studioListStudioPresets } from "@/services/api/_generated/spooled"
import { ApiFailure } from "@/services/api/api-failure"
import { studioKeys } from "./studio-keys"

const connectionOfError = (error: unknown): StudioConnection | Promise<never> => {
	if (!(error instanceof ApiFailure)) return Promise.reject(error)

	if (error.status === 503 || error.failure.kind === "DriverUnreachable") {
		return { kind: "not-connected" }
	}

	return { kind: "unreadable", failure: error.failure }
}

export const getStudioConnectionQueryOptions = () =>
	queryOptions({
		queryKey: studioKeys.connection(),
		queryFn: (): Promise<StudioConnection> =>
			studioListStudioPresets().then(
				(presets) => ({ kind: "connected", presets: studioPresetsFromApi(presets) }),
				connectionOfError,
			),
		// The Mac can wake or Studio can start at any time, so the screen asks again on its own.
		refetchInterval: 1000 * 30,
		staleTime: 1000 * 10,
	})
