import type { SortDirection } from "@/features/shared/components/data-table"
import type { JobPurpose, PrintOutcome } from "@/models/print-job"

// A slug never has an underscore, so no design can take this value.
export const noDesign = "_none"

export const shownAtOnce = 30

export type PrintSort = "started" | "name" | "result" | "minutes" | "grams" | "cost"

// What the address of the Prints screen holds. A field left out does not narrow the list.
export interface PrintsSearch {
	readonly result?: PrintOutcome
	readonly purpose?: JobPurpose
	readonly design?: string
	readonly needsDetails?: true
	readonly shown?: number
	// Newest first when left out.
	readonly sort?: PrintSort
	readonly dir?: SortDirection
	// The print open in the detail panel beside the table.
	readonly print?: string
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

const asPurpose = (value: unknown): JobPurpose | undefined => {
	switch (value) {
		case "stock":
		case "personal":
		case "test":
		case "gift":
			return value
		default:
			return undefined
	}
}

const asSort = (value: unknown): PrintSort | undefined => {
	switch (value) {
		case "started":
		case "name":
		case "result":
		case "minutes":
		case "grams":
		case "cost":
			return value
		default:
			return undefined
	}
}

const asDirection = (value: unknown): SortDirection | undefined =>
	value === "asc" || value === "desc" ? value : undefined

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
	...(search.purpose !== undefined && { purpose: search.purpose }),
	...(search.design !== undefined && { design: search.design }),
	...(search.needsDetails !== undefined && { needsDetails: search.needsDetails }),
	...(search.shown !== undefined && { shown: search.shown }),
	...(search.sort !== undefined && { sort: search.sort }),
	...(search.dir !== undefined && { dir: search.dir }),
	...(search.print !== undefined && { print: search.print }),
})

export const parsePrintsSearch = (raw: Record<string, unknown>): PrintsSearch =>
	withoutUndefined({
		result: asOutcome(raw.result),
		purpose: asPurpose(raw.purpose),
		design: asDesign(raw.design),
		needsDetails: raw.needsDetails === true ? true : undefined,
		shown: asShown(raw.shown),
		sort: asSort(raw.sort),
		dir: asDirection(raw.dir),
		print: typeof raw.print === "string" && raw.print !== "" ? raw.print : undefined,
	})

// A changed filter starts again at the top of the list.
export const changeFilter = (search: PrintsSearch, change: PrintsSearchChange): PrintsSearch =>
	withoutUndefined({ ...search, shown: undefined, ...change })

export const showMore = (search: PrintsSearch): PrintsSearch => ({
	...search,
	shown: (search.shown ?? shownAtOnce) + shownAtOnce,
})

export const hasFilter = (search: PrintsSearch) =>
	search.result !== undefined ||
	search.purpose !== undefined ||
	search.design !== undefined ||
	search.needsDetails !== undefined

// A first click sorts a column the way it reads best, a second click turns it round.
export const changeSort = (search: PrintsSearch, sort: PrintSort): PrintsSearch => {
	const current = search.sort ?? "started"
	const firstDirection: SortDirection = sort === "name" || sort === "result" ? "asc" : "desc"
	const dir = current === sort ? (sortDirection(search) === "asc" ? "desc" : "asc") : firstDirection

	return withoutUndefined({
		...search,
		sort: sort === "started" && dir === "desc" ? undefined : sort,
		dir: sort === "started" && dir === "desc" ? undefined : dir,
	})
}

export const sortDirection = (search: PrintsSearch): SortDirection =>
	search.dir ?? (search.sort === "name" || search.sort === "result" ? "asc" : "desc")

export const selectPrint = (search: PrintsSearch, id: string | undefined): PrintsSearch =>
	withoutUndefined({ ...search, print: id })
