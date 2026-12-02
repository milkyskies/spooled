import { DateTime, Effect, Option, Schema } from "effect"
import { AgentWrite, AgentWriteId } from "../../domain/models/agent-write"
import type { DbError } from "../../domain/repositories/db-error"
import { AgentWriteRepository } from "../../domain/repositories/agent-write-repository"
import { subjectOfCall } from "../../domain/services/agent-write-subject"
import { CurrentActor } from "../../domain/services/current-actor"
import { IdGenerator } from "../../domain/services/id-generator"

export const RecordAgentWriteInput = Schema.Struct({
	tool: Schema.String,
	payload: Schema.Unknown,
})
export type RecordAgentWriteInput = typeof RecordAgentWriteInput.Type

export const recordAgentWrite = (
	input: RecordAgentWriteInput,
): Effect.Effect<void, DbError, AgentWriteRepository | IdGenerator> =>
	Effect.gen(function* () {
		const writes = yield* AgentWriteRepository
		const ids = yield* IdGenerator
		const actor = yield* CurrentActor
		const subject = subjectOfCall(input.tool, input.payload)

		yield* writes.insert(
			AgentWrite.make({
				id: AgentWriteId.make(yield* ids.nextId()),
				actor: actor.name,
				tool: input.tool,
				subjectKind: Option.map(subject, (found) => found.kind),
				subjectRef: Option.map(subject, (found) => found.ref),
				at: DateTime.toDateUtc(yield* DateTime.now),
			}),
		)
	}).pipe(Effect.withSpan("recordAgentWrite", { attributes: { "agent_write.tool": input.tool } }))
