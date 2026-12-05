import { DateTime, Effect, Layer, Option, Ref, Schedule } from "effect"
import { checkPrinterSilence } from "../../application/use-case/check-printer-silence"
import { keepFailures } from "../../application/use-case/failure-log"
import { followPrinter } from "../../application/use-case/follow-printer"
import {
	prunePrinterSamples,
	recordPrinterSample,
} from "../../application/use-case/record-printer-sample"
import { saveRunFiles } from "../../application/use-case/save-run-files"
import {
	type CountdownSent,
	updatePrintCountdown,
} from "../../application/use-case/update-print-countdown"
import { PrinterConfig, type PrinterConnection } from "../../infrastructure/config"
import { CloudFilesLive } from "../../infrastructure/files/cloud-files"
import { bambuFeedLive } from "../../infrastructure/printer/bambu-feed"
import { bambuFilesLive } from "../../infrastructure/printer/bambu-files"
import { withKeptFiles } from "../../infrastructure/printer/kept-files"

const silenceCheckInterval = "30 seconds"

const watchSilence = Effect.gen(function* () {
	const listeningSince = yield* DateTime.nowAsDate

	yield* checkPrinterSilence({ listeningSince }).pipe(
		keepFailures("printer-listener", "check how long the printer has been quiet"),
		Effect.repeat(Schedule.spaced(silenceCheckInterval)),
	)
})

const sampleInterval = "1 minute"

const pruneInterval = "1 hour"

const countdownInterval = "15 seconds"

const sampling = recordPrinterSample.pipe(
	keepFailures("printer-listener", "store a printer sample"),
	Effect.repeat(Schedule.spaced(sampleInterval)),
)

const pruning = prunePrinterSamples.pipe(
	keepFailures("printer-listener", "delete old printer samples"),
	Effect.repeat(Schedule.spaced(pruneInterval)),
)

const countingDown = Effect.gen(function* () {
	const sent = yield* Ref.make<CountdownSent>(Option.none())

	yield* Ref.get(sent).pipe(
		Effect.flatMap(updatePrintCountdown),
		Effect.flatMap((next) => Ref.set(sent, next)),
		keepFailures("printer-listener", "update the print countdown"),
		Effect.repeat(Schedule.spaced(countdownInterval)),
	)
})

const runFileInterval = "15 seconds"

const savingRunFiles = saveRunFiles.pipe(
	keepFailures("printer-listener", "save the file of a print"),
	Effect.repeat(Schedule.spaced(runFileInterval)),
)

// Following the printer keeps the books of every print, so a listener that stops is the owner's to hear of.
const listen = followPrinter.pipe(keepFailures("printer-listener", "follow the printer"))

const listenerFor = (connection: PrinterConnection) =>
	Layer.effectDiscard(
		Effect.forkScoped(listen).pipe(
			Effect.andThen(Effect.forkScoped(watchSilence)),
			Effect.andThen(Effect.forkScoped(sampling)),
			Effect.andThen(Effect.forkScoped(pruning)),
			Effect.andThen(Effect.forkScoped(countingDown)),
			Effect.andThen(Effect.forkScoped(savingRunFiles)),
		),
	).pipe(
		Layer.provide([
			bambuFeedLive(connection),
			withKeptFiles.pipe(Layer.provide(bambuFilesLive(connection))),
			CloudFilesLive,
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
