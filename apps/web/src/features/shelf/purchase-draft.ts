import type { PurchaseFacts } from "@/models/spool-purchase"

// What the owner has typed, as the text of each field.
export interface PurchaseDraft {
	readonly shop: string
	readonly purchasedOn: string
	readonly priceYen: string
	readonly netGrams: string
}

export type PurchaseChanges = Partial<PurchaseFacts>

export const draftOf = (facts: PurchaseFacts): PurchaseDraft => ({
	shop: facts.shop,
	purchasedOn: facts.purchasedOn,
	priceYen: String(facts.priceYen),
	netGrams: String(facts.netGrams),
})

export const isValid = (draft: PurchaseDraft) =>
	draft.shop.trim() !== "" &&
	/^\d{4}-\d{2}-\d{2}$/u.test(draft.purchasedOn) &&
	draft.priceYen.trim() !== "" &&
	Number.isInteger(Number(draft.priceYen)) &&
	Number(draft.priceYen) >= 0 &&
	draft.netGrams.trim() !== "" &&
	Number(draft.netGrams) > 0

// Only the fields that differ from what the owner saw, so a save never writes back a value the owner did not touch.
export const changesOf = (
	seen: PurchaseFacts,
	draft: PurchaseDraft,
): PurchaseChanges | undefined => {
	const changes: PurchaseChanges = {
		...(draft.shop.trim() !== seen.shop && { shop: draft.shop.trim() }),
		...(draft.purchasedOn !== seen.purchasedOn && { purchasedOn: draft.purchasedOn }),
		...(Number(draft.priceYen) !== seen.priceYen && { priceYen: Number(draft.priceYen) }),
		...(Number(draft.netGrams) !== seen.netGrams && { netGrams: Number(draft.netGrams) }),
	}

	return Object.keys(changes).length === 0 ? undefined : changes
}

// A field the owner left as it was takes the newer value, and a field the owner typed in stays.
export const rebase = (
	draft: PurchaseDraft,
	seen: PurchaseFacts,
	latest: PurchaseFacts,
): PurchaseDraft => {
	const was = draftOf(seen)
	const now = draftOf(latest)

	return {
		shop: draft.shop === was.shop ? now.shop : draft.shop,
		purchasedOn: draft.purchasedOn === was.purchasedOn ? now.purchasedOn : draft.purchasedOn,
		priceYen: draft.priceYen === was.priceYen ? now.priceYen : draft.priceYen,
		netGrams: draft.netGrams === was.netGrams ? now.netGrams : draft.netGrams,
	}
}
