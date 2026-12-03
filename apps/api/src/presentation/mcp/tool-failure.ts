import { Cause, Context, Effect, Option } from "effect"
import { McpServer } from "effect/ai"
import {
	bugFailure,
	type Failing,
	type Failure,
	failureOf,
	needsLooking,
} from "../../domain/models/failure"
import { FailureLog } from "../../domain/services/failure-log"

// The tool being called, so a failure kept in the log says which call it came from.
const CurrentTool = Context.Reference<string>("CurrentTool", { defaultValue: () => "unknown" })

export const currentToolMiddleware = McpServer.middleware(
	Effect.succeed((effect, { method, target }) =>
		method === "tools/call" ? Effect.provideService(effect, CurrentTool, target) : effect,
	),
	{ global: true },
)

// Ends every tool handler, so the assistant gets the same Failure the web app does, and an error that cannot say its category, retry and message does not compile here. A defect would otherwise reach the assistant as a bare "internal server error".
export const answerTool =
	<S>(services: Context.Context<S | FailureLog>) =>
	<A, E extends Failing, R>(
		self: Effect.Effect<A, E, R>,
	): Effect.Effect<A, Failure, Exclude<R, S | FailureLog>> => {
		const log = Context.get(services, FailureLog)

		const keep = (failure: Failure) =>
			Effect.gen(function* () {
				const tool = yield* CurrentTool

				yield* log.record({ source: "mcp", context: { tool }, failure })

				return yield* Effect.fail(failure)
			})

		return self.pipe(
			Effect.catchCause((cause): Effect.Effect<never, Failure> => {
				if (Cause.hasInterruptsOnly(cause)) return Effect.interrupt

				const found = Cause.findErrorOption(cause)

				if (Option.isSome(found) && !Cause.hasDies(cause)) {
					const failure = failureOf(found.value)

					return needsLooking(found.value.category) ? keep(failure) : Effect.fail(failure)
				}

				return keep(bugFailure(cause))
			}),
			Effect.provide(services),
		)
	}
