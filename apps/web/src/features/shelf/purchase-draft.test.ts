import { describe, expect, it } from "vitest"
import { changesOf, draftOf, rebase } from "@/features/shelf/purchase-draft"
import type { PurchaseFacts } from "@/models/spool-purchase"

const seen: PurchaseFacts = {
	shop: "Amazon",
	purchasedOn: "2025-11-03",
	priceYen: 1980,
	netGrams: 1000,
}

describe("changesOf", () => {
	it("sends only the fields the owner changed", () => {
		const draft = { ...draftOf(seen), priceYen: "2980" }

		expect(changesOf(seen, draft)).toEqual({ priceYen: 2980 })
	})

	it("sends nothing when nothing changed", () => {
		expect(changesOf(seen, draftOf(seen))).toBeUndefined()
	})

	it("does not send a field the owner never touched after an assistant changed it", () => {
		const latest = { ...seen, netGrams: 750 }
		const typed = { ...draftOf(seen), priceYen: "2980" }
		const draft = rebase(typed, seen, latest)

		expect(changesOf(latest, draft)).toEqual({ priceYen: 2980 })
	})
})

describe("rebase", () => {
	it("takes the newer value of an untouched field and keeps what was typed", () => {
		const latest = { ...seen, netGrams: 750, priceYen: 2100 }
		const typed = { ...draftOf(seen), priceYen: "2980" }

		expect(rebase(typed, seen, latest)).toEqual({
			shop: "Amazon",
			purchasedOn: "2025-11-03",
			priceYen: "2980",
			netGrams: "750",
		})
	})
})
