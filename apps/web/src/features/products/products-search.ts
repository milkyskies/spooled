import type { TableSort } from "@/features/shared/table-sort"
import type { ListingPlatform } from "@/models/design-costs"
import type { ProductStatus } from "@/models/product"

export const productColumns = ["name", "design", "status", "stock", "cost"] as const

export type ProductColumn = (typeof productColumns)[number]

export const shopKeys: ReadonlyArray<ListingPlatform> = [
	"minne",
	"creema",
	"base",
	"mercari",
	"mercari_shops",
	"booth",
	"etsy",
	"other",
]

// Without a status the list shows the active products.
export type StatusFilter = ProductStatus | "all"

// What the address of the Products screen holds. A field left out does not narrow or reorder the list.
export interface ProductsSearch {
	readonly product?: string
	readonly status?: StatusFilter
	readonly shop?: ListingPlatform
	readonly find?: string
	readonly sort?: ProductColumn
	readonly desc?: true
}

export type ProductsSearchChange = {
	readonly [Field in keyof ProductsSearch]?: ProductsSearch[Field] | undefined
}

const asText = (value: unknown) => {
	switch (typeof value) {
		case "string":
			return value === "" ? undefined : value
		// The router reads text of digits as a number.
		case "number":
			return String(value)
		default:
			return undefined
	}
}

const asStatus = (value: unknown): StatusFilter | undefined => {
	switch (value) {
		case "active":
		case "retired":
		case "all":
			return value
		default:
			return undefined
	}
}

const asShop = (value: unknown) => shopKeys.find((shop) => shop === value)

const asColumn = (value: unknown) => productColumns.find((column) => column === value)

export const withoutUndefined = (search: ProductsSearchChange): ProductsSearch => ({
	...(search.product !== undefined && { product: search.product }),
	...(search.status !== undefined && { status: search.status }),
	...(search.shop !== undefined && { shop: search.shop }),
	...(search.find !== undefined && search.find !== "" && { find: search.find }),
	...(search.sort !== undefined && { sort: search.sort }),
	...(search.sort !== undefined && search.desc !== undefined && { desc: search.desc }),
})

export const parseProductsSearch = (raw: Record<string, unknown>): ProductsSearch =>
	withoutUndefined({
		product: asText(raw.product),
		status: asStatus(raw.status),
		shop: asShop(raw.shop),
		find: asText(raw.find),
		sort: asColumn(raw.sort),
		desc: raw.desc === true ? true : undefined,
	})

export const changeSearch = (search: ProductsSearch, change: ProductsSearchChange) =>
	withoutUndefined({ ...search, ...change })

export const tableSortOf = (search: ProductsSearch): TableSort | undefined =>
	search.sort && { column: search.sort, direction: search.desc ? "desc" : "asc" }

export const searchOfSort = (sort: TableSort): ProductsSearchChange => ({
	sort: asColumn(sort.column),
	desc: sort.direction === "desc" ? true : undefined,
})

export const hasFilter = (search: ProductsSearch) =>
	search.status !== undefined || search.shop !== undefined || search.find !== undefined
