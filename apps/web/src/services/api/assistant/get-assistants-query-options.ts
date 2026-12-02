import { queryOptions } from "@tanstack/react-query"
import { Assistant } from "@/models/agent-write"
import { assistantsListAssistants } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { assistantKeys } from "./assistant-keys"

export const getAssistantsQueryOptions = () =>
	queryOptions({
		queryKey: assistantKeys.list(),
		queryFn: async () => {
			const response = await assistantsListAssistants()

			if (response.status !== 200) {
				throw new UnexpectedResponse("ListAssistants", response.status, response.data)
			}

			return response.data.map(Assistant.fromApi)
		},
	})
