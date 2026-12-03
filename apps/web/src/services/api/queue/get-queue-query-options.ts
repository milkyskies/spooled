import { queryOptions } from "@tanstack/react-query"
import { QueueEntry } from "@/models/queue-entry"
import { queueListQueue } from "@/services/api/_generated/spooled"
import { queueKeys } from "./queue-keys"

export const getQueueQueryOptions = () =>
	queryOptions({
		queryKey: queueKeys.list(),
		queryFn: async () => {
			const body = await queueListQueue()

			return body.map(QueueEntry.fromApi)
		},
		refetchInterval: 1000 * 30,
	})
