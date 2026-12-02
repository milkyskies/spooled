import { queryOptions } from "@tanstack/react-query"
import { AgentWrite, type AgentWriteSubjectKind } from "@/models/agent-write"
import { assistantsListAgentWrites } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { assistantKeys } from "./assistant-keys"

interface AgentWritesFilter {
	readonly actor?: string
	readonly subject?: { readonly kind: AgentWriteSubjectKind; readonly ref: string }
}

export const getAgentWritesQueryOptions = (filter: AgentWritesFilter) =>
	queryOptions({
		queryKey: assistantKeys.writes(filter.actor, filter.subject?.kind, filter.subject?.ref),
		queryFn: async () => {
			const response = await assistantsListAgentWrites({
				...(filter.actor === undefined ? {} : { actor: filter.actor }),
				...(filter.subject === undefined
					? {}
					: { subjectKind: filter.subject.kind, subjectRef: filter.subject.ref }),
			})

			if (response.status !== 200) {
				throw new UnexpectedResponse("ListAgentWrites", response.status, response.data)
			}

			return response.data.map(AgentWrite.fromApi)
		},
	})
