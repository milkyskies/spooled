import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { type PrintStart, printStartFromApi } from "@/models/print-start"
import { printerStartPrint } from "@/services/api/_generated/spooled"
import { queueKeys } from "@/services/api/queue/queue-keys"
import { printerKeys } from "./printer-keys"

// The server's refusal, in words for the owner.
export class StartRefused extends Error {
	override readonly name = "StartRefused"
}

const refusalOf = (data: { _tag: string; reason?: string }) => {
	switch (data._tag) {
		case "PrinterControlNotSetUp":
			return "Printer control is not set up"
		case "QueueEntryNotFound":
			return "This run is no longer in the queue"
		default:
			return data.reason ?? "The start was refused"
	}
}

export const useStartPrint = createMutationHook<PrintStart, string>({
	mutationFn: async (queueEntryId) => {
		const response = await printerStartPrint({ queueEntryId })

		if (response.status !== 200) throw new StartRefused(refusalOf(response.data))

		return printStartFromApi(response.data)
	},
	invalidateKeys: () => [printerKeys.start(), queueKeys.list()],
})
