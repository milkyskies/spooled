import { createMutationHook } from "@/lib/query/create-mutation-hook"
import {
	type PrinterCommand,
	printerCommandFromApi,
	type SentOrder,
} from "@/models/printer-command"
import {
	printerPausePrint,
	printerResumePrint,
	printerSetPrinterTemperature,
	printerSetPrintSpeed,
	printerSkipObjects,
	printerStopPrint,
	printerUnloadSlot,
} from "@/services/api/_generated/spooled"
import { printerKeys } from "./printer-keys"

const call = (order: SentOrder) => {
	switch (order.kind) {
		case "pause":
			return printerPausePrint()
		case "resume":
			return printerResumePrint()
		case "stop":
			return printerStopPrint()
		case "skip-objects": {
			const [first, ...rest] = order.objectIds

			return printerSkipObjects({ objectIds: [first, ...rest] })
		}
		case "slot-unload":
			return printerUnloadSlot({ slot: order.slot })
		case "speed":
			return printerSetPrintSpeed({ level: order.level })
		case "temperature":
			return printerSetPrinterTemperature({ heater: order.heater, targetC: order.targetC })
		default: {
			const _exhaustive: never = order
			return _exhaustive
		}
	}
}

export const sendPrinterCommand = async (order: SentOrder): Promise<PrinterCommand> =>
	printerCommandFromApi(await call(order))

export const useSendPrinterCommand = createMutationHook<PrinterCommand, SentOrder>({
	mutationFn: sendPrinterCommand,
	invalidateKeys: () => [printerKeys.control(), printerKeys.status(), printerKeys.objects()],
})
