import { lifecycle } from "@/features/designs/design-groups"
import type { TableSort } from "@/features/shared/table-sort"
import type { DesignStatus } from "@/models/design"

export const designColumns = [
	"name",
	"status",
	"plates",
	"printed",
	"tasks",
	"estimate",
	"spent",
	"price",
	"stock",
] as const

export type DesignColumn = (typeof designColumns)[number]

// Without a status the list shows every design that is not retired.
export type StatusFilter = DesignStatus | "all"

// What the address of the Designs screen holds. A field left out does not narrow or reorder the list.
export interface DesignsSearch {
	readonly design?: string
	readonly status?: StatusFilter
	readonly find?: string
	readonly openTasks?: true
	readonly sort?: DesignColumn
	readonly desc?: true
}

export type DesignsSearchChange = {
	readonly [Field in keyof DesignsSearch]?: DesignsSearch[Field] | undefined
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
	if (value === "all") return "all"

	return lifecycle.find((status) => status === value)
}

const asColumn = (value: unknown) => designColumns.find((column) => column === value)

export const withoutUndefined = (search: DesignsSearchChange): DesignsSearch => ({
	...(search.design !== undefined && { design: search.design }),
	...(search.status !== undefined && { status: search.status }),
	...(search.find !== undefined && search.find !== "" && { find: search.find }),
	...(search.openTasks !== undefined && { openTasks: search.openTasks }),
	...(search.sort !== undefined && { sort: search.sort }),
	...(search.sort !== undefined && search.desc !== undefined && { desc: search.desc }),
})

export const parseDesignsSearch = (raw: Record<string, unknown>): DesignsSearch =>
	withoutUndefined({
		design: asText(raw.design),
		status: asStatus(raw.status),
		find: asText(raw.find),
		openTasks: raw.openTasks === true ? true : undefined,
		sort: asColumn(raw.sort),
		desc: raw.desc === true ? true : undefined,
	})

export const tableSortOf = (search: DesignsSearch): TableSort | undefined =>
	search.sort && { column: search.sort, direction: search.desc ? "desc" : "asc" }

export const searchOfSort = (sort: TableSort): DesignsSearchChange => ({
	sort: asColumn(sort.column),
	desc: sort.direction === "desc" ? true : undefined,
})
