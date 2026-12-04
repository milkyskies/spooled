import { createMutationHook } from "@/lib/query/create-mutation-hook"
import {
	type PrinterCommand,
	type PrinterOrder,
	printerCommandFromApi,
} from "@/models/printer-command"
import {
	printerPausePrint,
	printerResumePrint,
	printerSetPrinterFan,
	printerSetPrinterLight,
	printerSetPrinterTemperature,
	printerSetPrintSpeed,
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
		case "speed":
			return printerSetPrintSpeed({ level: order.level })
		case "light":
			return printerSetPrinterLight({ on: order.on })
		case "temperature":
			return printerSetPrinterTemperature({ heater: order.heater, targetC: order.targetC })
		case "fan":
			return printerSetPrinterFan({ fan: order.fan, percent: order.percent })
		default: {
			const _exhaustive: never = order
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
