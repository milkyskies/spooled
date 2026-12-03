import { createMutationHook } from "@/lib/query/create-mutation-hook"
import {
	type PrinterCommand,
	type PrinterOrder,
	printerCommandFromApi,
} from "@/models/printer-command"
import {
	printerPausePrint,
	printerResumePrint,
	printerSetChamberLight,
	printerStopPrint,
} from "@/services/api/_generated/spooled"
import { printerKeys } from "./printer-keys"

// The server's refusal, in words for the owner.
export class CommandRefused extends Error {
	override readonly name = "CommandRefused"
}

const refusalOf = (data: { _tag: string; reason?: string }) => {
	switch (data._tag) {
		case "PrinterControlNotSetUp":
			return "Printer control is not set up"
		case "PrinterCommandWaiting":
			return "Another command is still waiting for the printer"
		default:
			return data.reason ?? "The printer refused the command"
	}
}

const call = (order: PrinterOrder) => {
	switch (order.kind) {
		case "pause":
			return printerPausePrint()
		case "resume":
			return printerResumePrint()
		case "stop":
			return printerStopPrint()
		case "light":
			return printerSetChamberLight({ on: order.on })
		default: {
			const _exhaustive: never = order
			return _exhaustive
		}
	}
}

export const sendPrinterCommand = async (order: PrinterOrder): Promise<PrinterCommand> => {
	const response = await call(order)

	if (response.status !== 200) throw new CommandRefused(refusalOf(response.data))

	return printerCommandFromApi(response.data)
}

export const useSendPrinterCommand = createMutationHook<PrinterCommand, PrinterOrder>({
	mutationFn: sendPrinterCommand,
	invalidateKeys: () => [printerKeys.control(), printerKeys.status()],
})
