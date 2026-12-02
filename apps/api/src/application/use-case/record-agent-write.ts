import { DateTime, Effect, Option, Schema } from "effect"
import { AgentWrite, AgentWriteId } from "../../domain/models/agent-write"
import { Sku, Slug } from "../../domain/models/values"
import { AgentWriteRepository } from "../../domain/repositories/agent-write-repository"
import type { DbError } from "../../domain/repositories/db-error"
import { DesignRepository } from "../../domain/repositories/design-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"
import { type AgentWriteSubject, subjectOfCall } from "../../domain/services/agent-write-subject"
import { CurrentActor } from "../../domain/services/current-actor"
import { IdGenerator } from "../../domain/services/id-generator"

export const RecordAgentWriteInput = Schema.Struct({
	tool: Schema.String,
	payload: Schema.Unknown,
})
export type RecordAgentWriteInput = typeof RecordAgentWriteInput.Type

// A call may name a design or a product by an old slug or SKU, which still finds it. The log keeps the current one, because that is what the record's page asks for and what a later rename moves.
const withCurrentName = (subject: AgentWriteSubject) =>
	Effect.gen(function* () {
		switch (subject.kind) {
			case "design": {
				const slug = Schema.decodeUnknownOption(Slug)(subject.ref)

				if (Option.isNone(slug)) return subject

				const design = yield* (yield* DesignRepository).findBySlug(slug.value)

				return Option.match(design, {
					onNone: () => subject,
					onSome: (found) => ({ ...subject, ref: found.slug }),
				})
			}
			case "product": {
				const sku = Schema.decodeUnknownOption(Sku)(subject.ref)

				if (Option.isNone(sku)) return subject

				const product = yield* (yield* ProductRepository).findBySku(sku.value)

				return Option.match(product, {
					onNone: () => subject,
					onSome: (found) => ({ ...subject, ref: found.sku }),
				})
			}
			default:
				return subject
		}
	})

export const recordAgentWrite = (
	input: RecordAgentWriteInput,
): Effect.Effect<
	void,
	DbError,
	AgentWriteRepository | IdGenerator | DesignRepository | ProductRepository
> =>
	Effect.gen(function* () {
		const writes = yield* AgentWriteRepository
		const ids = yield* IdGenerator
		const actor = yield* CurrentActor
		const subject = yield* Effect.transposeOption(
			Option.map(subjectOfCall(input.tool, input.payload), withCurrentName),
		)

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
