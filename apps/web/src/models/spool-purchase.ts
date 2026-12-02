import type {
	SpoolPurchaseChangedEncodedCurrent,
	SpoolsCorrectSpoolPurchase200Effect,
} from "@/services/api/_generated/spooled"

export type PurchaseFacts = SpoolPurchaseChangedEncodedCurrent

export type PurchaseEffect = SpoolsCorrectSpoolPurchase200Effect

export type PurchaseAnswer =
	| { readonly kind: "effect"; readonly effect: PurchaseEffect }
	| { readonly kind: "changed"; readonly current: PurchaseFacts }
	| { readonly kind: "below-remaining"; readonly netGrams: number; readonly remainingGrams: number }
