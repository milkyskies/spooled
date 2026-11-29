import { Effect, Layer, Option } from "effect"
import { followPrinter } from "../../application/use-case/follow-printer"
import { PrinterConfig, type PrinterConnection } from "../../infrastructure/config"
import { bambuFeedLive } from "../../infrastructure/printer/bambu-feed"
import { bambuFilesLive } from "../../infrastructure/printer/bambu-files"

const listenerFor = (connection: PrinterConnection) =>
	Layer.effectDiscard(
		followPrinter.pipe(
			Effect.tapCause((cause) => Effect.logError("the printer listener stopped", cause)),
			Effect.forkScoped,
		),
	).pipe(Layer.provide([bambuFeedLive(connection), bambuFilesLive(connection)]))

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
