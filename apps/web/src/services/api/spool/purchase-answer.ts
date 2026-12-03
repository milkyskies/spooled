import { Option, Schema } from "effect"
import { detailOf } from "@/models/failure"
import { type PurchaseAnswer, type PurchaseEffect, PurchaseFacts } from "@/models/spool-purchase"
import { ApiFailure } from "@/services/api/api-failure"

const Grams = Schema.Number

// A conflict or a refusal is an answer the form shows in its own words; any other failure stays a failure.
const answerOfFailure = (error: unknown): Option.Option<PurchaseAnswer> => {
	if (!(error instanceof ApiFailure)) return Option.none()

	const { failure } = error

	switch (failure.kind) {
		case "SpoolPurchaseChanged":
			return Option.map(detailOf(failure, "current", PurchaseFacts), (current) => ({
				kind: "changed",
				current,
			}))
		case "NetGramsBelowRemaining":
			return Option.zipWith(
				detailOf(failure, "netGrams", Grams),
				detailOf(failure, "remainingGrams", Grams),
				(netGrams, remainingGrams) => ({ kind: "below-remaining", netGrams, remainingGrams }),
			)
		default:
			return Option.none()
	}
}

export const purchaseAnswerOf = (
	request: Promise<PurchaseEffect | { readonly effect: PurchaseEffect }>,
) =>
	request.then(
		(body): PurchaseAnswer => ({ kind: "effect", effect: "effect" in body ? body.effect : body }),
		(error: unknown) =>
			Option.match(answerOfFailure(error), {
				onSome: (answer) => answer,
				onNone: () => Promise.reject(error),
			}),
	)
