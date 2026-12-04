export type SortDirection = "ascending" | "descending"

export interface TableSort {
	readonly columnId: string
	readonly direction: SortDirection
}

export type SortValue = string | number | undefined

// A column sorts ascending on the first click, descending on the second, and goes back to the list's own order on the third.
export const nextSort = (
	current: TableSort | undefined,
	columnId: string,
): TableSort | undefined => {
	if (current?.columnId !== columnId) return { columnId, direction: "ascending" }

	if (current.direction === "ascending") return { columnId, direction: "descending" }

	return undefined
}

const compareValues = (left: SortValue, right: SortValue) => {
	if (typeof left === "number" && typeof right === "number") return left - right

	return String(left).localeCompare(String(right), "en", { numeric: true })
}

// Rows without a value go last in both directions, so a blank never heads the table.
export const sortRows = <Row>(
	rows: ReadonlyArray<Row>,
	sortValueOf: (row: Row) => SortValue,
	direction: SortDirection,
): ReadonlyArray<Row> => {
	const sign = direction === "ascending" ? 1 : -1

	return rows.toSorted((left, right) => {
		const leftValue = sortValueOf(left)
		const rightValue = sortValueOf(right)

		if (leftValue === undefined && rightValue === undefined) return 0
		if (leftValue === undefined) return 1
		if (rightValue === undefined) return -1

		return sign * compareValues(leftValue, rightValue)
	})
}
