import { OwnPrints } from "../models/own-prints"
import type { PrintJobRecord, PrintPurpose } from "../models/print-job"
import { filamentCostYen } from "./filament-cost"
import { toHundredths } from "./fraction"
import { japanDate } from "./japan-date"

// A test print is a trial for the business, so it is not the owner's own.
const isOwn = (purpose: PrintPurpose) => purpose === "personal" || purpose === "gift"

type CountedJob = Pick<PrintJobRecord, "purpose" | "startedAt" | "filaments">

// A failed or cancelled print used its filament too, so the outcome never matters.
export const ownPrints = (jobs: ReadonlyArray<CountedJob>, year: number | undefined): OwnPrints => {
	const counted = jobs.filter(
		(job) =>
			isOwn(job.purpose) &&
			(year === undefined || Number(japanDate(job.startedAt).slice(0, 4)) === year),
	)
	const usages = counted.flatMap((job) => job.filaments)
	const hundredths = usages.reduce((total, usage) => total + toHundredths(usage.grams), 0n)

	return new OwnPrints({
		filamentCostYen: filamentCostYen(usages),
		grams: Number(hundredths) / 100,
		printCount: counted.length,
	})
}
