import type { TableSort } from "@/features/shared/table-sort"

export const orderColumns = ["order", "shop", "paid", "shipBy", "status", "total"] as const

export type OrderColumn = (typeof orderColumns)[number]

export const statusGroups = ["waiting", "shipped", "cancelled"] as const

export type StatusGroup = (typeof statusGroups)[number]

// What the address of the Orders screen holds. A field left out does not narrow the list.
export interface OrdersSearch {
	readonly selected?: string
	readonly shop?: string
	readonly status?: StatusGroup
	readonly sort?: OrderColumn
	readonly desc?: true
}

export type OrdersSearchChange = {
	readonly [Field in keyof OrdersSearch]?: OrdersSearch[Field] | undefined
}

const asText = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined)

const asStatus = (value: unknown): StatusGroup | undefined =>
	statusGroups.find((group) => group === value)

const asColumn = (value: unknown): OrderColumn | undefined =>
	orderColumns.find((column) => column === value)

const withoutUndefined = (search: OrdersSearchChange): OrdersSearch => ({
	...(search.selected !== undefined && { selected: search.selected }),
	...(search.shop !== undefined && { shop: search.shop }),
	...(search.status !== undefined && { status: search.status }),
	...(search.sort !== undefined && { sort: search.sort }),
	...(search.sort !== undefined && search.desc !== undefined && { desc: search.desc }),
})

export const parseOrdersSearch = (raw: Record<string, unknown>): OrdersSearch =>
	withoutUndefined({
		selected: asText(raw.selected),
		shop: asText(raw.shop),
		status: asStatus(raw.status),
		sort: asColumn(raw.sort),
		desc: raw.desc === true ? true : undefined,
	})

export const changeSearch = (search: OrdersSearch, change: OrdersSearchChange) =>
	withoutUndefined({ ...search, ...change })

export const tableSortOf = (search: OrdersSearch): TableSort | undefined =>
	search.sort && { column: search.sort, direction: search.desc ? "desc" : "asc" }

export const searchOfSort = (sort: TableSort): OrdersSearchChange => ({
	sort: asColumn(sort.column),
	desc: sort.direction === "desc" ? true : undefined,
})

export const hasFilter = (search: OrdersSearch) =>
	search.shop !== undefined || search.status !== undefined
