import { Context, type Effect } from "effect"
import type { AgentWrite, AgentWriteSubjectKind, Assistant } from "../models/agent-write"
import type { DbError } from "./db-error"

export type AgentWriteFilter = {
	readonly actor?: string | undefined
	readonly subject?: { readonly kind: AgentWriteSubjectKind; readonly ref: string } | undefined
	readonly limit: number
}

export class AgentWriteRepository extends Context.Service<
	AgentWriteRepository,
	{
		readonly insert: (write: AgentWrite) => Effect.Effect<void, DbError>
		// Newest first.
		readonly find: (filter: AgentWriteFilter) => Effect.Effect<ReadonlyArray<AgentWrite>, DbError>
		// Most recently active first. A key that never wrote is not listed.
		readonly assistants: () => Effect.Effect<ReadonlyArray<Assistant>, DbError>
	}
>()("AgentWriteRepository") {}
