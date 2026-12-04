import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef } from "react"
import { failureText } from "@/models/failure"
import {
	orderOfJob,
	type StudioOrder,
	type StudioSlot,
	type StudioTarget,
} from "@/models/studio-job"
import { failureOfError } from "@/services/api/api-failure"
import { printerSlotKeys } from "@/services/api/printer-slot/printer-slot-keys"
import { getStudioConnectionQueryOptions } from "@/services/api/studio/get-studio-connection-query-options"
import { getStudioJobQueryOptions } from "@/services/api/studio/get-studio-job-query-options"
import { getStudioSlotWritesQueryOptions } from "@/services/api/studio/get-studio-slot-writes-query-options"
import { studioKeys } from "@/services/api/studio/studio-keys"
import { useStartStudioJob } from "@/services/api/studio/use-start-studio-job"
import { buttonState, jobOf, type StudioSnapshot } from "./studio-wording"

export function useStudio() {
	const queryClient = useQueryClient()
	// The buttons must show while the driver is unknown or away, so neither query suspends.
	const { data: job } = useQuery(getStudioJobQueryOptions())
	const { data: slotWrites } = useQuery(getStudioSlotWritesQueryOptions())
	const { data: connection } = useQuery(getStudioConnectionQueryOptions())
	const start = useStartStudioJob()
	const lastState = useRef(job?.state)

	useEffect(() => {
		const settled = lastState.current === "pending" && job?.state !== "pending"

		lastState.current = job?.state

		if (!settled) return

		queryClient.invalidateQueries({ queryKey: studioKeys.connection() })
		queryClient.invalidateQueries({ queryKey: studioKeys.slotWrites() })
		queryClient.invalidateQueries({ queryKey: printerSlotKeys.all })
	}, [job?.state, queryClient])

	const snapshot: StudioSnapshot = {
		connection,
		job,
		slotWrites,
		sending: start.isPending ? start.variables : undefined,
		refusal:
			start.error !== null && start.variables !== undefined
				? { order: start.variables, words: failureText(failureOfError(start.error)) }
				: undefined,
	}

	return {
		connection,
		job,
		stateOf: (target: StudioTarget) => buttonState(target, snapshot),
		// The slot's latest write, and whether the app is sending one to it right now.
		writeOf: (slot: StudioSlot) => ({
			job: jobOf({ kind: "slot-set", slot }, snapshot),
			sending:
				start.variables?.kind === "slot-set" && start.variables.slot === slot && start.isPending,
		}),
		run: (order: StudioOrder) => start.mutate(order),
		retry: () => {
			const order = job == null ? undefined : orderOfJob(job)

			if (order !== undefined) start.mutate(order)
		},
		// Retries the job the button for this target shows, which for a slot is its own latest write.
		retryOf: (target: StudioTarget) => () => {
			const own = jobOf(target, snapshot)
			const order = own === undefined ? undefined : orderOfJob(own)

			if (order !== undefined) start.mutate(order)
		},
	}
}
