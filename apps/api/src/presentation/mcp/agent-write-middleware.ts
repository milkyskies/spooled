import { Cause, Effect } from "effect"
import { McpServer } from "effect/ai"
import { recordAgentWrite } from "../../application/use-case/record-agent-write"
import type { AgentWriteRepository } from "../../domain/repositories/agent-write-repository"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { IdGenerator } from "../../domain/services/id-generator"

// A call that was refused or failed changed nothing, so only a successful call of a tool that is not read-only is kept.
export const agentWriteMiddleware = (readOnlyTools: ReadonlySet<string>) =>
	McpServer.middleware(
		Effect.gen(function* () {
			const services = yield* Effect.context<
				AgentWriteRepository | IdGenerator | DesignRepository | ProductRepository
			>()

			return (effect, { method, target, payload }) =>
				method !== "tools/call" || readOnlyTools.has(target)
					? effect
					: effect.pipe(
							Effect.tap((result) =>
								isRefusal(result)
									? Effect.void
									: recordAgentWrite({
											tool: target,
											payload: Reflect.get(Object(payload), "arguments"),
										}).pipe(
											Effect.provide(services),
											Effect.catchCause((cause) =>
												Effect.logWarning("Could not keep who wrote", Cause.pretty(cause)),
											),
										),
							),
						)
		}),
		{ global: true },
	)

const isRefusal = (result: unknown): boolean =>
	typeof result === "object" && result !== null && Reflect.get(result, "isError") === true
