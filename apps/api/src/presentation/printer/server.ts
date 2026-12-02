import { Cause, DateTime, Effect, Layer, Option, Ref, Schedule } from "effect"
import { checkPrinterSilence } from "../../application/use-case/check-printer-silence"
import { followPrinter } from "../../application/use-case/follow-printer"
import {
	prunePrinterSamples,
	recordPrinterSample,
} from "../../application/use-case/record-printer-sample"
import {
	type CountdownSent,
	updatePrintCountdown,
} from "../../application/use-case/update-print-countdown"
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

// A step that fails is made again at the next interval.
const logAndGoOn = (message: string) =>
	Effect.catchCauseIf(
		(cause: Cause.Cause<unknown>) => !Cause.hasInterrupts(cause),
		(cause: Cause.Cause<unknown>) => Effect.logError(message, cause),
	)

const sampleInterval = "1 minute"

const pruneInterval = "1 hour"

const countdownInterval = "15 seconds"

const sampling = recordPrinterSample.pipe(
	logAndGoOn("could not store a printer sample"),
	Effect.repeat(Schedule.spaced(sampleInterval)),
)

const pruning = prunePrinterSamples.pipe(
	logAndGoOn("could not delete old printer samples"),
	Effect.repeat(Schedule.spaced(pruneInterval)),
)

const countingDown = Effect.gen(function* () {
	const sent = yield* Ref.make<CountdownSent>(Option.none())

	yield* Ref.get(sent).pipe(
		Effect.flatMap(updatePrintCountdown),
		Effect.flatMap((next) => Ref.set(sent, next)),
		logAndGoOn("could not update the print countdown"),
		Effect.repeat(Schedule.spaced(countdownInterval)),
	)
})

const listen = followPrinter.pipe(
	Effect.tapCause((cause) => Effect.logError("the printer listener stopped", cause)),
)

const listenerFor = (connection: PrinterConnection) =>
	Layer.effectDiscard(
		Effect.forkScoped(listen).pipe(
			Effect.andThen(Effect.forkScoped(watchSilence)),
			Effect.andThen(Effect.forkScoped(sampling)),
			Effect.andThen(Effect.forkScoped(pruning)),
			Effect.andThen(Effect.forkScoped(countingDown)),
		),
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
