import { formatYen } from "@/lib/format"
import type { OwnPrints } from "@/models/own-prints"

export const ownPrintsSummary = (own: OwnPrints) => {
	if (own.printCount === 0) return "No own prints yet"

	const prints = own.printCount === 1 ? "print" : "prints"

	return `Own prints: ${formatYen(own.filamentCostYen)} of filament, ${own.printCount} ${prints}`
}
