import { Context, Effect, Layer, Option, Ref } from "effect"
import type { PrintStart } from "../models/print-start"

// Holds the latest start in memory. A restart forgets a start in progress, and the printer's next report shows whether the print runs.
export class PrintStarts extends Context.Service<
	PrintStarts,
	{
		readonly latest: Effect.Effect<Option.Option<PrintStart>>
		// False when another start is still in progress, and then nothing changes.
		readonly begin: (start: PrintStart) => Effect.Effect<boolean>
		// Changes the start only while it is the latest one and still in progress.
		readonly update: (
			id: string,
			change: (current: PrintStart) => PrintStart,
		) => Effect.Effect<Option.Option<PrintStart>>
	}
>()("PrintStarts") {}

export const isInProgress = (start: PrintStart) =>
	start.state === "preparing" || start.state === "starting"

export const PrintStartsLive = Layer.effect(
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
		})
	}),
)
