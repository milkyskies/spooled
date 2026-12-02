import { Array as Arr, DateTime, Duration, Effect, Option } from "effect"
import { AlertSubject } from "../../domain/models/alert"
import { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import { AlertChannel } from "../../domain/services/alert-channel"
import { alertKeys } from "../../domain/services/alert-keys"
import { PrinterMonitor } from "../../domain/services/printer-monitor"
import { raiseAlert } from "./raise-alert"

// A shorter silence is a dropped connection that usually comes back by itself.
const silence = Duration.minutes(5)

// Announces that the printer has gone quiet during a print, once for each print. listeningSince counts as the last word from a printer not heard since the server started.
export const checkPrinterSilence = ({ listeningSince }: { readonly listeningSince: Date }) =>
	Effect.gen(function* () {
		const channel = yield* AlertChannel
		const monitor = yield* PrinterMonitor
		const running = yield* RunningPrintRepository
		const now = yield* DateTime.nowAsDate
		const { updatedAt } = yield* monitor.latest
		const heardAt = Option.getOrElse(updatedAt, () => listeningSince)

		if (Option.isNone(channel.publicKey)) return

		if (now.getTime() - heardAt.getTime() < Duration.toMillis(silence)) return

		const open = (yield* running.findAll()).filter((print) => Option.isNone(print.ended))
		const current = Arr.last(open)

		if (Option.isNone(current)) return

		const { firstSeenAt, plateName } = current.value.run

		yield* raiseAlert({
			event: "printerLost",
			key: alertKeys.lost(firstSeenAt),
			subject: AlertSubject.cases.PrinterLost.make({ plate: plateName }),
		})
	})
