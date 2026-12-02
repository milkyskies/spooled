import type { PurchaseAnswer } from "@/models/spool-purchase"
import type {
	spoolsCorrectSpoolPurchaseResponse,
	spoolsPreviewSpoolPurchaseResponse,
} from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"

type PurchaseResponse = spoolsCorrectSpoolPurchaseResponse | spoolsPreviewSpoolPurchaseResponse

export const purchaseAnswerOf = (operation: string, response: PurchaseResponse): PurchaseAnswer => {
	switch (response.status) {
		case 200:
			return {
				kind: "effect",
				effect: "effect" in response.data ? response.data.effect : response.data,
			}
		case 409:
			return { kind: "changed", current: response.data.current }
		case 422:
			return {
				kind: "below-remaining",
				netGrams: response.data.netGrams,
				remainingGrams: response.data.remainingGrams,
			}
		case 404:
			throw new UnexpectedResponse(operation, response.status, response.data)
		default: {
			const _exhaustive: never = response

			return _exhaustive
		}
	}
}
