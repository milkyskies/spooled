import { createMutationHook } from "@/lib/query/create-mutation-hook"
import {
	type PrinterCommand,
	type PrinterOrder,
	printerCommandFromApi,
} from "@/models/printer-command"
import {
	printerPausePrint,
	printerResumePrint,
	printerStopPrint,
} from "@/services/api/_generated/spooled"
import { printerKeys } from "./printer-keys"

const call = (order: PrinterOrder) => {
	switch (order.kind) {
		case "pause":
			return printerPausePrint()
		case "resume":
			return printerResumePrint()
		case "stop":
			return printerStopPrint()
		default: {
			const _exhaustive: never = order.kind
			return _exhaustive
		}
	}
}

export const sendPrinterCommand = async (order: PrinterOrder): Promise<PrinterCommand> =>
	printerCommandFromApi(await call(order))

export const useSendPrinterCommand = createMutationHook<PrinterCommand, PrinterOrder>({
	mutationFn: sendPrinterCommand,
	invalidateKeys: () => [printerKeys.control(), printerKeys.status()],
})
