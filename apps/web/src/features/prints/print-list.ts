import { noDesign, type PrintSort, type PrintsSearch } from "@/features/prints/prints-search"
import type { SortDirection } from "@/features/shared/components/data-table"
import { japanDay } from "@/lib/format"
import type { Design } from "@/models/design"
import type { PrintJob } from "@/models/print-job"

export interface PrintDay {
	readonly day: string
	readonly jobs: ReadonlyArray<PrintJob>
}

const matchesDesign = (job: PrintJob, design: string | undefined) => {
	switch (design) {
		case undefined:
			return true
		case noDesign:
			return job.designSlug === undefined
		default:
			return job.designSlug === design
	}
}

const matches = (job: PrintJob, search: PrintsSearch) =>
	(search.result === undefined || job.outcome === search.result) &&
	(search.purpose === undefined || job.purpose === search.purpose) &&
	matchesDesign(job, search.design) &&
	(search.needsDetails === undefined || job.needsDetails)

export const filterPrints = (jobs: ReadonlyArray<PrintJob>, search: PrintsSearch) =>
	jobs.filter((job) => matches(job, search))

// Counts under the other filters, so the number is what a tap on the filter leaves.
export const countNeedingDetails = (jobs: ReadonlyArray<PrintJob>, search: PrintsSearch) =>
	filterPrints(jobs, { ...search, needsDetails: true }).length

// The days keep the order of the prints, which the API lists newest first.
export const groupByStartDay = (jobs: ReadonlyArray<PrintJob>): ReadonlyArray<PrintDay> =>
	[...new Set(jobs.map((job) => japanDay(job.startedAt)))].map((day) => ({
		day,
		jobs: jobs.filter((job) => japanDay(job.startedAt) === day),
	}))

export interface DesignChoice {
	readonly slug: string
	readonly name: string
}

// The chosen design stays a choice when none of its prints is recorded, because the address can name it.
export const designChoices = (
	jobs: ReadonlyArray<PrintJob>,
	designs: ReadonlyArray<Pick<Design, "slug" | "name">>,
	chosen: string | undefined,
): ReadonlyArray<DesignChoice> => {
	const printed = jobs.flatMap((job) => job.designSlug ?? [])
	const named = chosen === undefined || chosen === noDesign ? [] : [chosen]

	return [...new Set([...printed, ...named])]
		.map((slug) => ({
			slug,
			name: designs.find((design) => design.slug === slug)?.name ?? slug,
		}))
		.toSorted((one, other) => one.name.localeCompare(other.name))
}

const sortKey = (job: PrintJob, sort: PrintSort): string | number | undefined => {
	switch (sort) {
		case "started":
			return job.startedAt.getTime()
		case "name":
			return job.title.toLowerCase()
		case "result":
			return job.outcome
		case "minutes":
			return job.minutes
		case "grams":
			return job.grams
		case "cost":
			return job.totalCostYen
		default: {
			const _exhaustive: never = sort

			return _exhaustive
		}
	}
}

const compareKeys = (one: string | number, other: string | number) =>
	typeof one === "number" && typeof other === "number"
		? one - other
		: String(one).localeCompare(String(other))

// A print without the value sorts last either way, so the known ones stay together at the top.
export const sortPrints = (
	jobs: ReadonlyArray<PrintJob>,
	sort: PrintSort,
	dir: SortDirection,
): ReadonlyArray<PrintJob> =>
	jobs.toSorted((one, other) => {
		const left = sortKey(one, sort)
		const right = sortKey(other, sort)

		if (left === undefined || right === undefined) {
			if (left === right) return 0

			return left === undefined ? 1 : -1
		}

		const order = compareKeys(left, right)

		return dir === "asc" ? order : -order
	})
