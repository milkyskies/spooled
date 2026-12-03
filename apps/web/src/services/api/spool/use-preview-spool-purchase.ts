import { createMutationHook } from "@/lib/query/create-mutation-hook"
import type { PurchaseAnswer } from "@/models/spool-purchase"
import { spoolsPreviewSpoolPurchase } from "@/services/api/_generated/spooled"
import { purchaseAnswerOf } from "./purchase-answer"
import type { SpoolPurchaseVariables } from "./use-correct-spool-purchase"

export const usePreviewSpoolPurchase = createMutationHook<PurchaseAnswer, SpoolPurchaseVariables>({
	mutationFn: async ({ id, ...body }) => purchaseAnswerOf(spoolsPreviewSpoolPurchase(id, body)),
})
