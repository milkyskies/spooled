import type { TableSort } from "@/features/shared/table-sort"
import type { ListingStatus } from "@/models/listing"

export const listingColumns = ["title", "shop", "price", "stock", "updated"] as const

export type ListingColumn = (typeof listingColumns)[number]

// What the address of the Listings screen holds. A field left out does not narrow the list.
export interface ListingsSearch {
	readonly selected?: string
	readonly shop?: string
	readonly status?: ListingStatus
	readonly sort?: ListingColumn
	readonly desc?: true
}

export type ListingsSearchChange = {
	readonly [Field in keyof ListingsSearch]?: ListingsSearch[Field] | undefined
}

const asText = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined)

const asStatus = (value: unknown): ListingStatus | undefined => {
	switch (value) {
		case "draft":
		case "live":
		case "paused":
		case "ended":
			return value
		default:
			return undefined
	}
}

const asColumn = (value: unknown): ListingColumn | undefined =>
	listingColumns.find((column) => column === value)

export const withoutUndefined = (search: ListingsSearchChange): ListingsSearch => ({
	...(search.selected !== undefined && { selected: search.selected }),
	...(search.shop !== undefined && { shop: search.shop }),
	...(search.status !== undefined && { status: search.status }),
	...(search.sort !== undefined && { sort: search.sort }),
	...(search.sort !== undefined && search.desc !== undefined && { desc: search.desc }),
})

export const parseListingsSearch = (raw: Record<string, unknown>): ListingsSearch =>
	withoutUndefined({
		selected: asText(raw.selected),
		shop: asText(raw.shop),
		status: asStatus(raw.status),
		sort: asColumn(raw.sort),
		desc: raw.desc === true ? true : undefined,
	})

export const changeSearch = (search: ListingsSearch, change: ListingsSearchChange) =>
	withoutUndefined({ ...search, ...change })

export const tableSortOf = (search: ListingsSearch): TableSort | undefined =>
	search.sort && { column: search.sort, direction: search.desc ? "desc" : "asc" }

export const searchOfSort = (sort: TableSort): ListingsSearchChange => ({
	sort: asColumn(sort.column),
	desc: sort.direction === "desc" ? true : undefined,
})

export const hasFilter = (search: ListingsSearch) =>
	search.shop !== undefined || search.status !== undefined
