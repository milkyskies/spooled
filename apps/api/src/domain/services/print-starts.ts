import { Context, Effect, Layer, Option, Ref } from "effect"
import { PrintStart } from "../models/print-start"
import type { DbError } from "../repositories/db-error"

// The latest print start. The server keeps it in Postgres, and a start a restart caught in progress is settled as failed when the server starts again.
export class PrintStarts extends Context.Service<
	PrintStarts,
	{
		readonly latest: Effect.Effect<Option.Option<PrintStart>, DbError>
		// False when another start is still in progress, and then nothing changes.
		readonly begin: (start: PrintStart) => Effect.Effect<boolean, DbError>
		// Changes the start only while it is the latest one and still in progress.
		readonly update: (
			id: string,
			change: (current: PrintStart) => PrintStart,
		) => Effect.Effect<Option.Option<PrintStart>, DbError>
		// Links a run to the start while it is the latest one, in any state, unless it already has a run. The start becomes started, with no error.
		readonly linkRun: (
			id: string,
			firstSeenAt: Date,
			at: Date,
		) => Effect.Effect<Option.Option<PrintStart>, DbError>
	}
>()("PrintStarts") {}

export const isInProgress = (start: PrintStart) =>
	start.state === "preparing" || start.state === "starting"

// The start once the printer reported the run it sent, even when the start had failed after Send.
export const withRun = (start: PrintStart, firstSeenAt: Date, at: Date) =>
	new PrintStart({
		...start,
		state: "started",
		error: Option.none(),
		runFirstSeenAt: Option.some(firstSeenAt),
		settledAt: Option.some(at),
	})

// For tests that run without Postgres.
export const PrintStartsInMemory = Layer.effect(
	PrintStarts,
	Effect.gen(function* () {
		const held = yield* Ref.make(Option.none<PrintStart>())

		return PrintStarts.of({
			latest: Ref.get(held),
			begin: (start) =>
				Ref.modify(held, (current) =>
					Option.exists(current, isInProgress) ? [false, current] : [true, Option.some(start)],
				),
			update: (id, change) =>
				Ref.modify(held, (current) => {
					const live = Option.filter(current, (start) => start.id === id && isInProgress(start))

					if (Option.isNone(live)) return [Option.none(), current]

					const next = Option.some(change(live.value))

					return [next, next]
				}),
			linkRun: (id, firstSeenAt, at) =>
				Ref.modify(held, (current) => {
					const unlinked = Option.filter(
						current,
						(start) => start.id === id && Option.isNone(start.runFirstSeenAt),
					)

					if (Option.isNone(unlinked)) return [Option.none(), current]

					const next = Option.some(withRun(unlinked.value, firstSeenAt, at))

					return [next, next]
				}),
		})
	}),
)
