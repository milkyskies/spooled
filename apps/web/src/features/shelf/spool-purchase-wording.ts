import { formatYen } from "@/lib/format"
import type { PurchaseAnswer, PurchaseEffect, PurchaseFacts } from "@/models/spool-purchase"

const signed = (amount: number) =>
	amount === 0 ? "unchanged" : `${amount > 0 ? "up" : "down"} ${formatYen(Math.abs(amount))}`

const printsText = (count: number) =>
	`${count} ${count === 1 ? "print uses" : "prints use"} this spool`

export const effectLines = (effect: PurchaseEffect): ReadonlyArray<string> => {
	const lines = [
		effect.printCount === 0
			? "No recorded print used this spool, so no print cost changes."
			: `${printsText(effect.printCount)}. Their cost in total: ${signed(effect.costChangeYen)}.`,
		`Cash total: ${signed(effect.cashOutChangeYen)}.`,
	]

	const years = effect.years.map((year) =>
		year.closed
			? `The ${year.year} report was closed and changes. Spool purchases: ${signed(year.spoolPurchasesChangeYen)}.`
			: `The ${year.year} report. Spool purchases: ${signed(year.spoolPurchasesChangeYen)}.`,
	)

	return [...lines, ...years]
}

export const isNoChange = (effect: PurchaseEffect) =>
	effect.printCount === 0 && effect.cashOutChangeYen === 0 && effect.years.length === 0

export const answerProblem = (answer: PurchaseAnswer): string | undefined => {
	switch (answer.kind) {
		case "effect":
			return undefined
		case "changed":
			return `This spool was corrected meanwhile. It now reads ${factsText(answer.current)}. Check the figures and try again.`
		case "below-remaining":
			return `The spool has ${answer.remainingGrams} g left, which is more than ${answer.netGrams} g.`
		default: {
			const _exhaustive: never = answer

			return _exhaustive
		}
	}
}

export const factsText = (facts: PurchaseFacts) =>
	`${facts.shop}, ${facts.purchasedOn}, ${formatYen(facts.priceYen)}, ${facts.netGrams} g`
