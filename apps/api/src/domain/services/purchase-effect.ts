import type { PrintJobFilament } from "../models/print-job"
import type { SpoolId } from "../models/spool"
import type { PurchaseEffect, PurchaseFacts, YearEffect } from "../models/spool-purchase"
import type { CalendarDate } from "../models/values"
import { filamentCostYen } from "./filament-cost"

const yearOf = (date: CalendarDate) => Number(date.slice(0, 4))

const yearEffects = (
	before: PurchaseFacts,
	after: PurchaseFacts,
	currentYear: number,
): ReadonlyArray<YearEffect> => {
	const yearBefore = yearOf(before.purchasedOn)
	const yearAfter = yearOf(after.purchasedOn)

	const effect = (year: number, spoolPurchasesChangeYen: number): YearEffect => ({
		year,
		spoolPurchasesChangeYen,
		closed: year < currentYear,
	})

	if (yearBefore !== yearAfter) {
		return [effect(yearBefore, -before.priceYen), effect(yearAfter, after.priceYen)]
	}

	return before.priceYen === after.priceYen
		? []
		: [effect(yearAfter, after.priceYen - before.priceYen)]
}

const repriced = (
	filaments: ReadonlyArray<PrintJobFilament>,
	spoolId: SpoolId,
	facts: PurchaseFacts,
): ReadonlyArray<PrintJobFilament> =>
	filaments.map((filament) =>
		filament.spoolId === spoolId
			? { ...filament, spoolPriceYen: facts.priceYen, spoolNetGrams: facts.netGrams }
			: filament,
	)

// Every figure is worked out from the spool as it is stored, so this only describes what the next read will show and nothing is kept.
export const purchaseEffect = ({
	spoolId,
	before,
	after,
	jobs,
	today,
}: {
	readonly spoolId: SpoolId
	readonly before: PurchaseFacts
	readonly after: PurchaseFacts
	// The filaments of each recorded print.
	readonly jobs: ReadonlyArray<ReadonlyArray<PrintJobFilament>>
	readonly today: CalendarDate
}): PurchaseEffect => {
	const using = jobs.filter((filaments) =>
		filaments.some((filament) => filament.spoolId === spoolId),
	)

	return {
		printCount: using.length,
		costChangeYen: using.reduce(
			(change, filaments) =>
				change +
				filamentCostYen(repriced(filaments, spoolId, after)) -
				filamentCostYen(repriced(filaments, spoolId, before)),
			0,
		),
		cashOutChangeYen: after.priceYen - before.priceYen,
		years: yearEffects(before, after, yearOf(today)),
	}
}
