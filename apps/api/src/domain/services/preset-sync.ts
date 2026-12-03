import { Context, Effect, Layer, Option, Queue, Ref } from "effect"
import { type PresetSyncStatus, type SyncTrigger, uncheckedStatus } from "../models/preset-sync"

// The preset sync's status and its waiting triggers, in memory. A restart forgets the status, and the hourly check that runs at start fills it again.
export class PresetSync extends Context.Service<
	PresetSync,
	{
		readonly status: Effect.Effect<PresetSyncStatus>
		readonly update: (change: (status: PresetSyncStatus) => PresetSyncStatus) => Effect.Effect<void>
		// Never waits: a trigger that arrives while a sync runs is kept for the next round.
		readonly request: (trigger: SyncTrigger) => Effect.Effect<void>
		// Waits for at least one trigger and takes every trigger waiting, so a burst of changes runs one sync.
		readonly next: Effect.Effect<ReadonlyArray<SyncTrigger>>
	}
>()("PresetSync") {}

export const PresetSyncLive = Layer.effect(
	PresetSync,
	Effect.gen(function* () {
		const status = yield* Ref.make(uncheckedStatus)
		const triggers = yield* Queue.unbounded<SyncTrigger>()

		return PresetSync.of({
			status: Ref.get(status),
			update: (change) => Ref.update(status, change),
			request: (trigger) => Queue.offer(triggers, trigger).pipe(Effect.asVoid),
			next: Queue.takeBetween(triggers, 1, Number.POSITIVE_INFINITY),
		})
	}),
)

// Asks the running sync loop for a sync. Does nothing where no loop runs, such as the MCP server on stdio, whose hourly check is the API server's.
export const requestPresetSync = (trigger: SyncTrigger) =>
	Effect.serviceOption(PresetSync).pipe(
		Effect.flatMap(
			Option.match({
				onNone: () => Effect.void,
				onSome: (sync) => sync.request(trigger),
			}),
		),
	)
