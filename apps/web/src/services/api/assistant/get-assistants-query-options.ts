import { queryOptions } from "@tanstack/react-query"
import { Assistant } from "@/models/agent-write"
import { assistantsListAssistants } from "@/services/api/_generated/spooled"
import { assistantKeys } from "./assistant-keys"

export const getAssistantsQueryOptions = () =>
	queryOptions({
		queryKey: assistantKeys.list(),
		queryFn: async () => {
			const body = await assistantsListAssistants()

			return body.map(Assistant.fromApi)
		},
	})
