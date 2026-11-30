import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query"
import { type QueueEntry, RunChange } from "@/models/queue-entry"
import { queueUpdateQueueEntry } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { queueKeys } from "./queue-keys"

interface ChangeRunOptions {
	readonly onError: () => void
}

export const useChangeRun = (id: string, options: ChangeRunOptions) => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationKey: queueKeys.changesOf(id),
		// Changes of one run go out one at a time, so a tick and its undo reach the server in the order of the taps.
		scope: { id: `queue-run-${id}` },
		// The default holds a request back while the browser is offline, which would show a tick as done that may never be sent.
		networkMode: "always",
		mutationFn: async (change: RunChange) => {
			const response = await queueUpdateQueueEntry(id, { ...change })

			if (response.status !== 200) {
				throw new UnexpectedResponse("UpdateQueueEntry", response.status, response.data)
			}

			return response.data
		},
		// The answer is stored before the change stops being pending, so the tick never flashes back in between.
		onSuccess: async (stored) => {
			await queryClient.cancelQueries({ queryKey: queueKeys.list() })

			queryClient.setQueryData<ReadonlyArray<QueueEntry>>(queueKeys.list(), (entries) =>
				entries?.map((entry) => (entry.id === id ? entry.withStored(stored) : entry)),
			)
		},
		onError: options.onError,
		onSettled: () => {
			// This change still counts as running here. The last one refetches for all of them.
			if (queryClient.isMutating({ mutationKey: queueKeys.changes() }) > 1) return

			void queryClient.invalidateQueries({ queryKey: queueKeys.list() })
		},
	})
}

// In the order of the taps.
export const usePendingRunChanges = (id: string): ReadonlyArray<RunChange> =>
	useMutationState({
		filters: { mutationKey: queueKeys.changesOf(id), status: "pending" },
		select: (mutation) => mutation.state.variables,
	}).filter((variables) => variables instanceof RunChange)
