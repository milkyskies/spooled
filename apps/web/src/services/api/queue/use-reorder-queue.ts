import { createOptimisticMutationHook } from "@/lib/query/create-optimistic-mutation-hook"
import { QueueEntry } from "@/models/queue-entry"
import { queueUpdateQueueEntry } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { queueKeys } from "./queue-keys"

export interface PriorityChange {
	readonly id: string
	readonly priority: number
}

interface ReorderQueueVariables {
	readonly changes: ReadonlyArray<PriorityChange>
}

const withPriorities = (
	entries: ReadonlyArray<QueueEntry>,
	changes: ReadonlyArray<PriorityChange>,
): ReadonlyArray<QueueEntry> => {
	const priorities = new Map(changes.map((change) => [change.id, change.priority]))

	const updated = entries.map((entry) => {
		const priority = priorities.get(entry.id)

		if (priority === undefined) return entry

		return new QueueEntry({ ...entry, priority })
	})

	// Same order the API lists in: due date (none last), then priority, highest first. Estimated finish times stay stale until the refetch.
	return updated.toSorted((left, right) => {
		const leftDue = left.dueOn ?? "9999-99-99"
		const rightDue = right.dueOn ?? "9999-99-99"

		if (leftDue !== rightDue) return leftDue < rightDue ? -1 : 1

		return right.priority - left.priority
	})
}

export const useReorderQueue = createOptimisticMutationHook<
	void,
	ReorderQueueVariables,
	unknown,
	ReadonlyArray<QueueEntry> | undefined
>({
	mutationFn: async (variables) => {
		const responses = await Promise.all(
			variables.changes.map((change) =>
				queueUpdateQueueEntry(change.id, { priority: change.priority }),
			),
		)

		const failed = responses.find((response) => response.status !== 200)

		if (failed) throw new UnexpectedResponse("UpdateQueueEntry", failed.status, failed.data)
	},
	optimistic: {
		cancelQueries: [queueKeys.list()],
		getCacheData: (client) => client.getQueryData<ReadonlyArray<QueueEntry>>(queueKeys.list()),
		updateCache: (client, variables, current) => {
			if (current) client.setQueryData(queueKeys.list(), withPriorities(current, variables.changes))

			return current
		},
		rollbackCache: (client, saved) => client.setQueryData(queueKeys.list(), saved),
	},
	invalidateKeys: () => [queueKeys.list()],
})
