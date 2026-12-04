import { queryOptions } from "@tanstack/react-query"
import { QueueDay } from "@/models/queue-day"
import { queueGetQueueDay } from "@/services/api/_generated/spooled"
import { queueKeys } from "./queue-keys"

export const getQueueDayQueryOptions = () =>
	queryOptions({
		queryKey: queueKeys.day(),
		queryFn: async () => QueueDay.fromApi(await queueGetQueueDay()),
		refetchInterval: 1000 * 30,
	})
