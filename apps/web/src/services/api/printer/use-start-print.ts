import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { type PrintStart, printStartFromApi } from "@/models/print-start"
import { printerStartPrint } from "@/services/api/_generated/spooled"
import { queueKeys } from "@/services/api/queue/queue-keys"
import { printerKeys } from "./printer-keys"

export const useStartPrint = createMutationHook<PrintStart, string>({
	mutationFn: async (queueEntryId) => printStartFromApi(await printerStartPrint({ queueEntryId })),
	invalidateKeys: () => [printerKeys.start(), queueKeys.list()],
})
