import { Effect, HashMap, Layer, Ref, Semaphore } from "effect"
import type { CommandStatus } from "../domain/models/command"
import { CommandStore, IdGenerator, StudioLock } from "../domain/repositories/command-store"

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
			StudioLock.of({ withStudio: (effect) => semaphore.withPermit(effect) }),
		),
	),
)

export const IdGeneratorLive = Layer.succeed(IdGenerator, {
	next: Effect.sync(() => crypto.randomUUID()),
})
