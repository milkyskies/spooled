import { Context, Effect, HashMap, Layer, Option, Ref } from "effect"
import type { StudioJob } from "../models/studio-job"

// Holds the latest Studio job in memory, as PrinterCommands holds the latest printer command. A restart forgets a pending job, and Studio's folder or the printer's report shows what happened to it.
export class StudioJobs extends Context.Service<
	StudioJobs,
	{
		readonly latest: Effect.Effect<Option.Option<StudioJob>>
		// False when another job is still pending, and then nothing changes.
		readonly begin: (job: StudioJob) => Effect.Effect<boolean>
		// Changes the job only while it is the latest one and still pending.
		readonly settle: (
			id: string,
			settled: (pending: StudioJob) => StudioJob,
		) => Effect.Effect<Option.Option<StudioJob>>
	}
>()("StudioJobs") {}

const isPending = (job: Option.Option<StudioJob>) =>
	Option.exists(job, ({ state }) => state === "pending")

export const StudioJobsLive = Layer.effect(
	StudioJobs,
	Effect.gen(function* () {
		const held = yield* Ref.make(Option.none<StudioJob>())

		return StudioJobs.of({
			latest: Ref.get(held),
			begin: (job) =>
				Ref.modify(held, (current) =>
					isPending(current) ? [false, current] : [true, Option.some(job)],
				),
			settle: (id, settled) =>
				Ref.modify(held, (current) => {
					const pending = Option.filter(current, (job) => job.id === id && job.state === "pending")

					if (Option.isNone(pending)) return [Option.none(), current]

					const next = Option.some(settled(pending.value))

					return [next, next]
				}),
		})
	}),
)

// The preset files spooled built for an import, kept in memory until the driver has fetched them through a signed link. Only the last few are kept, because a link works for minutes.
export class PresetBundles extends Context.Service<
	PresetBundles,
	{
		readonly put: (id: string, bytes: Uint8Array) => Effect.Effect<void>
		readonly get: (id: string) => Effect.Effect<Option.Option<Uint8Array>>
	}
>()("PresetBundles") {}

const keptBundles = 3

export const PresetBundlesLive = Layer.effect(
	PresetBundles,
	Effect.gen(function* () {
		const empty: ReadonlyArray<string> = []
		const held = yield* Ref.make({ order: empty, bytes: HashMap.empty<string, Uint8Array>() })

		return PresetBundles.of({
			put: (id, bytes) =>
				Ref.update(held, ({ order, bytes: all }) => {
					const next = [...order, id]
					const dropped = next.slice(0, Math.max(0, next.length - keptBundles))

					return {
						order: next.slice(dropped.length),
						bytes: dropped.reduce(
							(kept, old) => HashMap.remove(kept, old),
							HashMap.set(all, id, bytes),
						),
					}
				}),
			get: (id) => Ref.get(held).pipe(Effect.map(({ bytes }) => HashMap.get(bytes, id))),
		})
	}),
)
