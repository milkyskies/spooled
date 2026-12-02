import { formatGrams } from "@/lib/format"
import type { SpoolChangeKind } from "@/models/spool-change"

export const kindText = (kind: SpoolChangeKind) => {
	switch (kind) {
		case "opening":
			return "Grams when the list began"
		case "bought":
			return "Bought"
		case "imported":
			return "Added from a spool file"
		case "printed":
			return "Printed"
		case "printCorrected":
			return "Print corrected"
		case "weighed":
			return "Weighed"
		case "adjusted":
			return "Set by hand"
		default: {
			const unknown: never = kind
			return unknown
		}
	}
}

export const signedGrams = (grams: number) => {
	if (grams > 0) return `+${formatGrams(grams)}`

	if (grams < 0) return `−${formatGrams(-grams)}`

	return formatGrams(0)
}

// What a weighing would do to the grams the spool shows, said before it is saved.
export const weighingText = (left: number, read: number) => {
	const difference = Math.round((read - left) * 100) / 100

	if (difference === 0) return `The spool shows ${formatGrams(left)} too.`

	const direction = difference < 0 ? "less" : "more"

	return `The spool shows ${formatGrams(left)}. The scale finds ${formatGrams(Math.abs(difference))} ${direction}.`
}

// A reading the scale could show: a number of grams, at most two decimals, not below zero.
export const readGrams = (typed: string): number | undefined => {
	const text = typed.trim().replace(",", ".")

	if (!/^\d+(\.\d{1,2})?$/u.test(text)) return undefined

	return Number(text)
}
