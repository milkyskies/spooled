import { createMutationHook } from "@/lib/query/create-mutation-hook"
import type { PurchaseAnswer, PurchaseFacts } from "@/models/spool-purchase"
import { spoolsCorrectSpoolPurchase } from "@/services/api/_generated/spooled"
import { designKeys } from "@/services/api/design/design-keys"
import { printJobKeys } from "@/services/api/print-job/print-job-keys"
import { queueKeys } from "@/services/api/queue/queue-keys"
import { reportKeys } from "@/services/api/report/report-keys"
import { purchaseAnswerOf } from "./purchase-answer"
import { spoolKeys } from "./spool-keys"

export interface SpoolPurchaseVariables {
	readonly id: string
	readonly replaces: PurchaseFacts
	readonly shop?: string
	readonly purchasedOn?: string
	readonly priceYen?: number
	readonly netGrams?: number
}

export const useCorrectSpoolPurchase = createMutationHook<PurchaseAnswer, SpoolPurchaseVariables>({
	mutationFn: async ({ id, ...body }) =>
		purchaseAnswerOf("CorrectSpoolPurchase", await spoolsCorrectSpoolPurchase(id, body)),
	// The cost of every print on the spool follows its price, so every screen that shows a cost refetches.
	invalidateKeys: () => [
		spoolKeys.all,
		queueKeys.all,
		printJobKeys.all,
		designKeys.costs(),
		reportKeys.all,
	],
})
