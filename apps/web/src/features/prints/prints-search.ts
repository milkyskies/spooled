import type { PrintOutcome } from "@/models/print-job"

// A slug never has an underscore, so no design can take this value.
export const noDesign = "_none"

export const shownAtOnce = 30

// What the address of the Prints screen holds. A field left out does not narrow the list.
export interface PrintsSearch {
	readonly result?: PrintOutcome
	readonly design?: string
	readonly needsDetails?: true
	readonly shown?: number
}

// An undefined field takes itself out of the address.
export type PrintsSearchChange = {
	readonly [Field in keyof PrintsSearch]?: PrintsSearch[Field] | undefined
}

const asOutcome = (value: unknown): PrintOutcome | undefined => {
	switch (value) {
		case "success":
		case "failed":
		case "cancelled":
			return value
		default:
			return undefined
	}
}

const asDesign = (value: unknown) => {
	switch (typeof value) {
		case "string":
			return value === "" ? undefined : value
		// The router reads a slug of digits as a number.
		case "number":
			return String(value)
		default:
			return undefined
	}
}

const asShown = (value: unknown) =>
	typeof value === "number" && Number.isInteger(value) && value > shownAtOnce ? value : undefined

export const withoutUndefined = (search: PrintsSearchChange): PrintsSearch => ({
	...(search.result !== undefined && { result: search.result }),
	...(search.design !== undefined && { design: search.design }),
	...(search.needsDetails !== undefined && { needsDetails: search.needsDetails }),
	...(search.shown !== undefined && { shown: search.shown }),
})

export const parsePrintsSearch = (raw: Record<string, unknown>): PrintsSearch =>
	withoutUndefined({
		result: asOutcome(raw.result),
		design: asDesign(raw.design),
		needsDetails: raw.needsDetails === true ? true : undefined,
		shown: asShown(raw.shown),
	})

// A changed filter starts again at the top of the list.
export const changeFilter = (search: PrintsSearch, change: PrintsSearchChange): PrintsSearch =>
	withoutUndefined({ ...search, shown: undefined, ...change })

export const showMore = (search: PrintsSearch): PrintsSearch => ({
	...search,
	shown: (search.shown ?? shownAtOnce) + shownAtOnce,
})

export const hasFilter = (search: PrintsSearch) =>
	search.result !== undefined || search.design !== undefined || search.needsDetails !== undefined
