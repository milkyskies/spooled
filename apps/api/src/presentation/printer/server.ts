import { Cause, DateTime, Effect, Layer, Option, Schedule } from "effect"
import { checkPrinterSilence } from "../../application/use-case/check-printer-silence"
import { followPrinter } from "../../application/use-case/follow-printer"
import { PrinterConfig, type PrinterConnection } from "../../infrastructure/config"
import { bambuFeedLive } from "../../infrastructure/printer/bambu-feed"
import { bambuFilesLive } from "../../infrastructure/printer/bambu-files"
import { withKeptFiles } from "../../infrastructure/printer/kept-files"

const silenceCheckInterval = "30 seconds"

const watchSilence = Effect.gen(function* () {
	const listeningSince = yield* DateTime.nowAsDate

	yield* checkPrinterSilence({ listeningSince }).pipe(
		// A check that fails is made again at the next interval.
		Effect.catchCauseIf(
			(cause) => !Cause.hasInterrupts(cause),
			(cause) => Effect.logError("could not check how long the printer has been quiet", cause),
		),
		Effect.repeat(Schedule.spaced(silenceCheckInterval)),
	)
})

const listen = followPrinter.pipe(
	Effect.tapCause((cause) => Effect.logError("the printer listener stopped", cause)),
)

const listenerFor = (connection: PrinterConnection) =>
	Layer.effectDiscard(
		Effect.forkScoped(listen).pipe(Effect.andThen(Effect.forkScoped(watchSilence))),
	).pipe(
		Layer.provide([
			bambuFeedLive(connection),
			withKeptFiles.pipe(Layer.provide(bambuFilesLive(connection))),
		]),
	)

export const PrinterListenerLive = Layer.unwrap(
	Effect.gen(function* () {
		const connection = yield* PrinterConfig

		if (Option.isNone(connection)) {
			yield* Effect.logInfo(
				"printer listener off: PRINTER_HOST, PRINTER_SERIAL and PRINTER_ACCESS_CODE turn it on",
			)

			return Layer.empty
		}

		yield* Effect.logInfo("printer listener on")

		return listenerFor(connection.value)
	}),
)
