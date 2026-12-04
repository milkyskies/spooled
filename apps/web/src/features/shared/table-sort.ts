export type SortDirection = "ascending" | "descending"

export interface TableSort {
	readonly column: string
	readonly direction: SortDirection
}

export type Compare<Row> = (left: Row, right: Row) => number

// A second press on the same column turns its order round; a new column starts from the smallest.
export const nextSort = (current: TableSort | undefined, column: string): TableSort => {
	if (current?.column !== column) return { column, direction: "ascending" }

	return { column, direction: current.direction === "ascending" ? "descending" : "ascending" }
}

// Rows that compare equal keep the order they came in, in both directions.
export const sortRows = <Row>(
	rows: ReadonlyArray<Row>,
	compare: Compare<Row> | undefined,
	direction: SortDirection,
): ReadonlyArray<Row> => {
	if (compare === undefined) return rows

	const sign = direction === "ascending" ? 1 : -1

	return rows.toSorted((left, right) => sign * compare(left, right))
}

export const compareText = (left: string, right: string) => left.localeCompare(right, "ja")
