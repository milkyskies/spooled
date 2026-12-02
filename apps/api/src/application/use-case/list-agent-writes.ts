import { Effect, Schema } from "effect"
import { type AgentWrite, AgentWriteSubjectKind } from "../../domain/models/agent-write"
import { AgentWriteRepository } from "../../domain/repositories/agent-write-repository"
import type { DbError } from "../../domain/repositories/db-error"

const writeLimit = 100

export const ListAgentWritesInput = Schema.Struct({
	actor: Schema.optionalKey(
		Schema.String.annotate({ description: "Only the writes of the API key with this name." }),
	),
	subjectKind: Schema.optionalKey(AgentWriteSubjectKind),
	subjectRef: Schema.optionalKey(
		Schema.String.annotate({
			description: "The identifier of the record, such as a design's slug. Sent with subjectKind.",
		}),
	),
})
export type ListAgentWritesInput = typeof ListAgentWritesInput.Type

export const listAgentWrites = (
	input: ListAgentWritesInput,
): Effect.Effect<ReadonlyArray<AgentWrite>, DbError, AgentWriteRepository> =>
	Effect.gen(function* () {
		const writes = yield* AgentWriteRepository
		const { actor, subjectKind, subjectRef } = input

		return yield* writes.find({
			actor,
			subject:
				subjectKind !== undefined && subjectRef !== undefined
					? { kind: subjectKind, ref: subjectRef }
					: undefined,
			limit: writeLimit,
		})
	}).pipe(Effect.withSpan("listAgentWrites"))
