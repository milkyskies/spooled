import { Schema } from "effect"
import type { SpoolsCorrectSpoolPurchase200Effect } from "@/services/api/_generated/spooled"

export const PurchaseFacts = Schema.Struct({
	shop: Schema.String,
	purchasedOn: Schema.String,
	priceYen: Schema.Number,
	netGrams: Schema.Number,
})
export type PurchaseFacts = typeof PurchaseFacts.Type

export type PurchaseEffect = SpoolsCorrectSpoolPurchase200Effect

export type PurchaseAnswer =
	| { readonly kind: "effect"; readonly effect: PurchaseEffect }
	| { readonly kind: "changed"; readonly current: PurchaseFacts }
	| { readonly kind: "below-remaining"; readonly netGrams: number; readonly remainingGrams: number }
