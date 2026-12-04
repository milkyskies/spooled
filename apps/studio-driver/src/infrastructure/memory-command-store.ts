import { Effect, HashMap, Layer, Option, Ref, Semaphore } from "effect"
import type { CommandStatus } from "../domain/models/command"
import {
	CommandStore,
	IdGenerator,
	type PreparedPrint,
	PreparedPrints,
	StudioLock,
} from "../domain/repositories/command-store"

// Commands live only in memory. spooled asks about a command within seconds, so a restart losing them costs nothing.
export const MemoryCommandStoreLive = Layer.effect(
	CommandStore,
	Effect.gen(function* () {
		const busy = yield* Ref.make(false)
		const statuses = yield* Ref.make(HashMap.empty<string, CommandStatus>())

		return CommandStore.of({
			claim: Ref.modify(busy, (taken) => [!taken, true]),
			release: Ref.set(busy, false),
			save: (id, status) => Ref.update(statuses, HashMap.set(id, status)),
			get: (id) => Ref.get(statuses).pipe(Effect.map(HashMap.get(id))),
		})
	}),
)

export const StudioLockLive = Layer.effect(
	StudioLock,
	Semaphore.make(1).pipe(
		Effect.map((semaphore) =>
			StudioLock.of({
				withStudio: (effect) => semaphore.withPermit(effect),
				withStudioWithin: (wait) => (effect) =>
					Effect.scoped(
						semaphore.takeScoped(1).pipe(
							Effect.timeoutOption(wait),
							Effect.flatMap(
								Option.match({
									onNone: () => Effect.succeedNone,
									onSome: () => Effect.asSome(effect),
								}),
							),
						),
					),
			}),
		),
	),
)

export const IdGeneratorLive = Layer.succeed(IdGenerator, {
	next: Effect.sync(() => crypto.randomUUID()),
})

export const MemoryPreparedPrintsLive = Layer.effect(
	PreparedPrints,
	Ref.make(Option.none<PreparedPrint>()).pipe(
		Effect.map((prepared) =>
			PreparedPrints.of({
				current: Ref.get(prepared),
				set: (print) => Ref.set(prepared, Option.some(print)),
				clear: Ref.set(prepared, Option.none()),
			}),
		),
	),
)
