import { createOptimisticMutationHook } from "@/lib/query/create-optimistic-mutation-hook"
import type { QueueEntry, QueueStatus } from "@/models/queue-entry"
import { queueUpdateQueueEntry } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { queueKeys } from "./queue-keys"

interface UpdateQueueEntryVariables {
	readonly id: string
	readonly status: Extract<QueueStatus, "done" | "cancelled">
}

export const useUpdateQueueEntryStatus = createOptimisticMutationHook<
	void,
	UpdateQueueEntryVariables,
	unknown,
	ReadonlyArray<QueueEntry> | undefined
>({
	mutationFn: async (variables) => {
		const response = await queueUpdateQueueEntry(variables.id, { status: variables.status })

		if (response.status !== 200) {
			throw new UnexpectedResponse("UpdateQueueEntry", response.status, response.data)
		}
	},
	optimistic: {
		cancelQueries: [queueKeys.list()],
		getCacheData: (client) => client.getQueryData<ReadonlyArray<QueueEntry>>(queueKeys.list()),
		updateCache: (client, variables, current) => {
			client.setQueryData<ReadonlyArray<QueueEntry>>(queueKeys.list(), (entries) =>
				entries?.filter((entry) => entry.id !== variables.id),
			)

			return current
		},
		rollbackCache: (client, saved) => client.setQueryData(queueKeys.list(), saved),
	},
	invalidateKeys: () => [queueKeys.list()],
})
