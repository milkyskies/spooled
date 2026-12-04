import { createOptimisticMutationHook } from "@/lib/query/create-optimistic-mutation-hook"
import { QueueEntry, type QueuePin } from "@/models/queue-entry"
import { queueUpdateQueueEntry } from "@/services/api/_generated/spooled"
import { queueKeys } from "./queue-keys"

interface PinQueueEntryVariables {
	readonly id: string
	// Null removes the pin, so spooled plans the run again.
	readonly pin: QueuePin | null
}

// A run pinned to a place moves there at once. The planned times stay stale until the refetch.
export const withPin = (
	entries: ReadonlyArray<QueueEntry>,
	{ id, pin }: PinQueueEntryVariables,
): ReadonlyArray<QueueEntry> => {
	const moved = entries.find((entry) => entry.id === id)

	if (!moved) return entries

	const pinned = new QueueEntry({ ...moved, pin: pin ?? undefined })
	const others = entries.filter((entry) => entry.id !== id)

	if (pin?.kind !== "place") return entries.map((entry) => (entry.id === id ? pinned : entry))

	const printing = others.filter((entry) => entry.status === "printing")
	const waiting = others.filter((entry) => entry.status !== "printing")

	return [...printing, ...waiting.toSpliced(pin.place - 1, 0, pinned)]
}

export const usePinQueueEntry = createOptimisticMutationHook<
	void,
	PinQueueEntryVariables,
	unknown,
	ReadonlyArray<QueueEntry> | undefined
>({
	mutationFn: async ({ id, pin }) => {
		await queueUpdateQueueEntry(id, {
			pin:
				pin?.kind === "startAt" ? { kind: "startAt", notBefore: pin.notBefore.toISOString() } : pin,
		})
	},
	optimistic: {
		cancelQueries: [queueKeys.list()],
		getCacheData: (client) => client.getQueryData<ReadonlyArray<QueueEntry>>(queueKeys.list()),
		updateCache: (client, variables, current) => {
			if (current) client.setQueryData(queueKeys.list(), withPin(current, variables))

			return current
		},
		rollbackCache: (client, saved) => client.setQueryData(queueKeys.list(), saved),
	},
	invalidateKeys: () => [queueKeys.list()],
})
