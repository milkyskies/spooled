import { Schema } from "effect"
import { Spool } from "./spool"
import { CalendarDate, Name, PositiveGrams, Yen } from "./values"
import { Year } from "./year-report"

export const PurchaseFacts = Schema.Struct({
	shop: Name,
	purchasedOn: CalendarDate,
	priceYen: Yen,
	netGrams: PositiveGrams,
})
export type PurchaseFacts = typeof PurchaseFacts.Type

export const YearEffect = Schema.Struct({
	year: Year,
	spoolPurchasesChangeYen: Schema.Int.annotate({
		description:
			"How much the year report's spool purchases for this year change. Profit changes by the same amount in the other direction.",
	}),
	closed: Schema.Boolean.annotate({
		description:
			"True for a year before the current one in Japan, which may already have been reported to the tax office.",
	}),
})
export type YearEffect = typeof YearEffect.Type

export const PurchaseEffect = Schema.Struct({
	printCount: Schema.Int.annotate({
		description: "Recorded prints that took filament from this spool.",
	}),
	costChangeYen: Schema.Int.annotate({
		description:
			"The change in the filament cost of those prints in total, each print rounded to a whole yen as it is shown.",
	}),
	cashOutChangeYen: Schema.Int.annotate({
		description: "The change in what the cash total counts as paid out.",
	}),
	years: Schema.Array(YearEffect).annotate({
		description: "The year reports that change, empty when none does.",
	}),
})
export type PurchaseEffect = typeof PurchaseEffect.Type

export const CorrectedSpoolPurchase = Schema.Struct({
	spool: Spool,
	effect: PurchaseEffect,
})
export type CorrectedSpoolPurchase = typeof CorrectedSpoolPurchase.Type
