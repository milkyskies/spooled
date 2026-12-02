import { Effect } from "effect"
import type { Assistant } from "../../domain/models/agent-write"
import { AgentWriteRepository } from "../../domain/repositories/agent-write-repository"
import type { DbError } from "../../domain/repositories/db-error"

export const listAssistants = (): Effect.Effect<
	ReadonlyArray<Assistant>,
	DbError,
	AgentWriteRepository
> =>
	Effect.gen(function* () {
		const writes = yield* AgentWriteRepository

		return yield* writes.assistants()
	}).pipe(Effect.withSpan("listAssistants"))
