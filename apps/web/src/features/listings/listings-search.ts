import type { SortDirection, TableSort } from "@/features/shared/table-sort"
import type { ListingStatus } from "@/models/listing"

export const listingColumns = ["title", "shop", "price", "stock", "updated"] as const

export type ListingColumn = (typeof listingColumns)[number]

// What the address of the Listings screen holds. A field left out does not narrow the list.
export interface ListingsSearch {
	readonly selected?: string
	readonly shop?: string
	readonly status?: ListingStatus
	readonly sort?: ListingColumn
	readonly order?: SortDirection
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

const asOrder = (value: unknown): SortDirection | undefined =>
	value === "descending" ? "descending" : undefined

export const withoutUndefined = (search: ListingsSearchChange): ListingsSearch => ({
	...(search.selected !== undefined && { selected: search.selected }),
	...(search.shop !== undefined && { shop: search.shop }),
	...(search.status !== undefined && { status: search.status }),
	...(search.sort !== undefined && { sort: search.sort }),
	...(search.sort !== undefined && search.order === "descending" && { order: search.order }),
})

export const parseListingsSearch = (raw: Record<string, unknown>): ListingsSearch =>
	withoutUndefined({
		selected: asText(raw.selected),
		shop: asText(raw.shop),
		status: asStatus(raw.status),
		sort: asColumn(raw.sort),
		order: asOrder(raw.order),
	})

export const changeSearch = (search: ListingsSearch, change: ListingsSearchChange) =>
	withoutUndefined({ ...search, ...change })

export const tableSortOf = (search: ListingsSearch): TableSort | undefined =>
	search.sort === undefined
		? undefined
		: { column: search.sort, direction: search.order ?? "ascending" }

export const searchOfSort = (sort: TableSort): ListingsSearchChange => ({
	sort: asColumn(sort.column),
	order: sort.direction,
})

export const hasFilter = (search: ListingsSearch) =>
	search.shop !== undefined || search.status !== undefined
