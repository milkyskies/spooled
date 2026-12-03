import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef } from "react"
import { orderOfJob, type StudioOrder, type StudioTarget } from "@/models/studio-job"
import { printerSlotKeys } from "@/services/api/printer-slot/printer-slot-keys"
import { getStudioConnectionQueryOptions } from "@/services/api/studio/get-studio-connection-query-options"
import { getStudioJobQueryOptions } from "@/services/api/studio/get-studio-job-query-options"
import { studioKeys } from "@/services/api/studio/studio-keys"
import { StudioJobRefusal, useStartStudioJob } from "@/services/api/studio/use-start-studio-job"
import { buttonState, type StudioSnapshot } from "./studio-wording"

export function useStudio() {
	const queryClient = useQueryClient()
	// The buttons must show while the driver is unknown or away, so neither query suspends.
	const { data: job } = useQuery(getStudioJobQueryOptions())
	const { data: connection } = useQuery(getStudioConnectionQueryOptions())
	const start = useStartStudioJob()
	const lastState = useRef(job?.state)

	useEffect(() => {
		const settled = lastState.current === "pending" && job?.state !== "pending"

		lastState.current = job?.state

		if (!settled) return

		queryClient.invalidateQueries({ queryKey: studioKeys.connection() })
		queryClient.invalidateQueries({ queryKey: printerSlotKeys.all })
	}, [job?.state, queryClient])

	const snapshot: StudioSnapshot = {
		connection,
		job,
		sending: start.isPending ? start.variables : undefined,
		refusal:
			start.error instanceof StudioJobRefusal && start.variables !== undefined
				? { order: start.variables, words: start.error.message }
				: undefined,
	}

	return {
		connection,
		job,
		stateOf: (target: StudioTarget) => buttonState(target, snapshot),
		run: (order: StudioOrder) => start.mutate(order),
		retry: () => {
			const order = job == null ? undefined : orderOfJob(job)

			if (order !== undefined) start.mutate(order)
		},
	}
}
