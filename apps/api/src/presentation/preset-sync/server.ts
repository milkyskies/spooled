import { Cause, Effect, Layer } from "effect"
import { noteFailure } from "../../application/use-case/failure-log"
import {
	checkHourly,
	runPresetSyncs,
	watchDriverReach,
} from "../../application/use-case/sync-studio-presets"
import { PrinterControl } from "../../domain/services/printer-control"

// A sync that dies goes to the failure log and the loop goes on, so the next trigger still syncs.
const keptAlive = <A, E, R>(loop: Effect.Effect<A, E, R>, what: string) =>
	loop.pipe(
		Effect.catchCauseIf(
			(cause) => !Cause.hasInterrupts(cause),
			(cause) => noteFailure("driver", `run the preset sync ${what}`, cause),
		),
		Effect.forever,
	)

export const PresetSyncRunnerLive = Layer.effectDiscard(
	Effect.gen(function* () {
		const control = yield* PrinterControl

		if (!control.setUp) return

		yield* Effect.forkScoped(keptAlive(runPresetSyncs, "loop"))
		yield* Effect.forkScoped(keptAlive(checkHourly, "hourly check"))
		yield* Effect.forkScoped(keptAlive(watchDriverReach, "watch on the driver"))
	}),
)
