import { Context, Effect, HashMap, Layer, Option, Ref } from "effect"
import type { StudioJob } from "../models/studio-job"
import type { StudioSlot } from "../models/studio-slot"
import type { DbError } from "../repositories/db-error"

// The latest Studio job, and the latest slot-set of each slot. The server keeps them in Postgres, and a job a restart caught pending is settled as failed when the server starts again.
export class StudioJobs extends Context.Service<
	StudioJobs,
	{
		readonly latest: Effect.Effect<Option.Option<StudioJob>, DbError>
		// The latest slot-set of each slot that had one, ordered by slot, so a later import does not hide how a slot's write ended.
		readonly slotWrites: Effect.Effect<ReadonlyArray<StudioJob>, DbError>
		// False when another job is still pending, and then nothing changes.
		readonly begin: (job: StudioJob) => Effect.Effect<boolean, DbError>
		// Changes the job only while it is the latest one and still pending.
		readonly settle: (
			id: string,
			settled: (pending: StudioJob) => StudioJob,
		) => Effect.Effect<Option.Option<StudioJob>, DbError>
	}
>()("StudioJobs") {}

const isPending = (job: Option.Option<StudioJob>) =>
	Option.exists(job, ({ state }) => state === "pending")

type Held = {
	readonly latest: Option.Option<StudioJob>
	readonly bySlot: HashMap.HashMap<StudioSlot, StudioJob>
}

const holding = (held: Held, job: StudioJob): Held => ({
	latest: Option.some(job),
	bySlot: Option.match(job.slot, {
		onNone: () => held.bySlot,
		onSome: (slot) => HashMap.set(held.bySlot, slot, job),
	}),
})

// For tests that run without Postgres.
export const StudioJobsInMemory = Layer.effect(
	StudioJobs,
	Effect.gen(function* () {
		const held = yield* Ref.make<Held>({ latest: Option.none(), bySlot: HashMap.empty() })

		return StudioJobs.of({
			latest: Ref.get(held).pipe(Effect.map(({ latest }) => latest)),
			slotWrites: Ref.get(held).pipe(
				Effect.map(({ bySlot }) =>
					Array.from(HashMap.values(bySlot)).toSorted((a, b) =>
						Option.getOrElse(a.slot, () => "").localeCompare(Option.getOrElse(b.slot, () => "")),
					),
				),
			),
			begin: (job) =>
				Ref.modify(held, (current) =>
					isPending(current.latest) ? [false, current] : [true, holding(current, job)],
				),
			settle: (id, settled) =>
				Ref.modify(held, (current) => {
					const pending = Option.filter(
						current.latest,
						(job) => job.id === id && job.state === "pending",
					)

					if (Option.isNone(pending)) return [Option.none(), current]

					const next = settled(pending.value)

					return [Option.some(next), holding(current, next)]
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
