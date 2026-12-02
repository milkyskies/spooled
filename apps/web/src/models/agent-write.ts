import { Data } from "effect"
import type { AgentWriteEncoded, AssistantEncoded } from "@/services/api/_generated/spooled"

export type AgentWriteSubjectKind = NonNullable<AgentWriteEncoded["subjectKind"]>

export class AgentWrite extends Data.Class<{
	readonly id: string
	readonly actor: string
	readonly tool: string
	readonly subjectKind: AgentWriteSubjectKind | undefined
	readonly subjectRef: string | undefined
	readonly at: Date
}> {
	static fromApi(dto: AgentWriteEncoded): AgentWrite {
		return new AgentWrite({
			id: dto.id,
			actor: dto.actor,
			tool: dto.tool,
			subjectKind: dto.subjectKind ?? undefined,
			subjectRef: dto.subjectRef ?? undefined,
			at: new Date(dto.at),
		})
	}
}

export class Assistant extends Data.Class<{
	readonly name: string
	readonly writeCount: number
	readonly lastWriteAt: Date
}> {
	static fromApi(dto: AssistantEncoded): Assistant {
		return new Assistant({ ...dto, lastWriteAt: new Date(dto.lastWriteAt) })
	}
}
