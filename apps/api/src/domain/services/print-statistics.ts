import { Array as Arr, Option, Order, Record } from "effect"
import type { PrintJobRecord } from "../models/print-job"
import type { ApartKind } from "../models/print-statistics"
import {
	ApartTotals,
	DesignTotals,
	FilamentGrams,
	MonthTotals,
	PrintStatistics,
	RunTotals,
} from "../models/print-statistics"
import { FilamentKey, Slug } from "../models/values"
import { toHundredths } from "./fraction"
import { japanDate } from "./japan-date"

type CountedJob = Pick<
	PrintJobRecord,
	"outcome" | "purpose" | "needsReview" | "startedAt" | "minutes" | "designSlug" | "filaments"
>

const gramsOf = (job: CountedJob) =>
	job.filaments.reduce((total, usage) => total + toHundredths(usage.grams), 0n)

const rateOf = (completed: number, failed: number) =>
	completed + failed === 0
		? Option.none<number>()
		: Option.some(Math.round((completed / (completed + failed)) * 1000) / 10)

export const totalsOf = (jobs: ReadonlyArray<CountedJob>): RunTotals => {
	const completed = jobs.filter((job) => job.outcome === "success").length
	const failed = jobs.filter((job) => job.outcome === "failed").length
	const grams = jobs.reduce((total, job) => total + gramsOf(job), 0n)

	return new RunTotals({
		runs: jobs.length,
		completed,
		failed,
		cancelled: jobs.length - completed - failed,
		successRatePercent: rateOf(completed, failed),
		minutes: jobs.reduce((total, job) => total + Option.getOrElse(job.minutes, () => 0), 0),
		grams: Number(grams) / 100,
		runsWithoutMinutes: jobs.filter((job) => Option.isNone(job.minutes)).length,
		runsWithoutGrams: jobs.filter((job) => job.filaments.length === 0).length,
	})
}

// A flagged print is kept apart whatever its purpose, because its numbers are not trusted yet.
const apartKindOf = (job: CountedJob): Option.Option<ApartKind> => {
	if (job.needsReview) return Option.some("review")

	switch (job.purpose) {
		case "stock":
			return Option.none()
		case "test":
		case "personal":
		case "gift":
			return Option.some(job.purpose)
		default: {
			const exhaustive: never = job.purpose

			return exhaustive
		}
	}
}

const apartOrder: ReadonlyArray<ApartKind> = ["review", "test", "personal", "gift"]

const grouped = (jobs: ReadonlyArray<CountedJob>, keyOf: (job: CountedJob) => string) =>
	Record.toEntries(Arr.groupBy(jobs, keyOf))

// Counts the recorded prints started in a year in Japan, or all of them without a year. A cost is not counted here, so no money rule is made.
export const printStatistics = (
	jobs: ReadonlyArray<CountedJob>,
	year: number | undefined,
): PrintStatistics => {
	const counted = jobs.filter(
		(job) => year === undefined || Number(japanDate(job.startedAt).slice(0, 4)) === year,
	)
	const stock = counted.filter((job) => Option.isNone(apartKindOf(job)))
	const apart = apartOrder.flatMap((kind) => {
		const own = counted.filter((job) => Option.contains(apartKindOf(job), kind))

		return own.length === 0 ? [] : [new ApartTotals({ kind, totals: totalsOf(own) })]
	})
	const months = grouped(stock, (job) => japanDate(job.startedAt).slice(0, 7)).map(
		([month, own]) => new MonthTotals({ month, totals: totalsOf(own) }),
	)
	const designs = grouped(stock, (job) => Option.getOrElse(job.designSlug, () => "")).map(
		([slug, own]) =>
			new DesignTotals({
				designSlug: slug === "" ? Option.none() : Option.some(Slug.make(slug)),
				totals: totalsOf(own),
			}),
	)
	const byFilament = Arr.groupBy(
		stock.flatMap((job) => job.filaments.map((usage) => ({ job, usage }))),
		({ usage }) => usage.filamentKey,
	)
	const filaments = Record.toEntries(byFilament).map(
		([filamentKey, uses]) =>
			new FilamentGrams({
				filamentKey: FilamentKey.make(filamentKey),
				grams:
					Number(uses.reduce((total, { usage }) => total + toHundredths(usage.grams), 0n)) / 100,
				runs: new Set(uses.map(({ job }) => job)).size,
			}),
	)

	return new PrintStatistics({
		stock: totalsOf(stock),
		apart,
		months: Arr.sort(
			months,
			Order.mapInput(Order.flip(Order.String), (month: MonthTotals) => month.month),
		),
		designs: Arr.sort(
			designs,
			Order.mapInput(Order.flip(Order.Number), (design: DesignTotals) => design.totals.runs),
		),
		filaments: Arr.sort(
			filaments,
			Order.mapInput(Order.flip(Order.Number), (filament: FilamentGrams) => filament.grams),
		),
	})
}
