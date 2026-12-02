import { and, count, desc, eq, max } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Schema } from "effect"
import { AgentWrite, Assistant } from "../../domain/models/agent-write"
import {
	type AgentWriteFilter,
	AgentWriteRepository,
} from "../../domain/repositories/agent-write-repository"
import { rowReaders, wrapDbError } from "./query"
import { agentWriteTable } from "./schema"

const writes = rowReaders(AgentWrite)
const assistants = rowReaders(Assistant)
const encode = Schema.encodeEffect(AgentWrite)

export const AgentWriteRepositoryLive = Layer.effect(
	AgentWriteRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const insert = (write: AgentWrite) =>
			wrapDbError(
				encode(write).pipe(
					Effect.flatMap((row) => db.insert(agentWriteTable).values(row)),
					Effect.asVoid,
				),
			)

		const find = (filter: AgentWriteFilter) =>
			writes.many(
				db
					.select()
					.from(agentWriteTable)
					.where(
						and(
							filter.actor === undefined ? undefined : eq(agentWriteTable.actor, filter.actor),
							filter.subject && eq(agentWriteTable.subjectKind, filter.subject.kind),
							filter.subject && eq(agentWriteTable.subjectRef, filter.subject.ref),
						),
					)
					.orderBy(desc(agentWriteTable.at), desc(agentWriteTable.id))
					.limit(filter.limit),
			)

		const listAssistants = () =>
			assistants.many(
				db
					.select({
						name: agentWriteTable.actor,
						writeCount: count(),
						lastWriteAt: max(agentWriteTable.at),
					})
					.from(agentWriteTable)
					.groupBy(agentWriteTable.actor)
					.orderBy(desc(max(agentWriteTable.at)), agentWriteTable.actor),
			)

		return AgentWriteRepository.of({ insert, find, assistants: listAssistants })
	}),
)
