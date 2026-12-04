export type SortDirection = "asc" | "desc"

export type SortValue = string | number | undefined

export interface TableSort {
	readonly column: string
	readonly direction: SortDirection
}

const compareValues = (first: string | number, second: string | number) => {
	if (typeof first === "number" && typeof second === "number") return first - second

	return String(first).localeCompare(String(second))
}

// A row without a value goes last in either direction, because an empty cell at the top hides the rows that answer the sort.
export const sortRows = <Row>(
	rows: ReadonlyArray<Row>,
	sortValue: (row: Row) => SortValue,
	direction: SortDirection,
): ReadonlyArray<Row> => {
	const sign = direction === "asc" ? 1 : -1

	return rows.toSorted((first, second) => {
		const firstValue = sortValue(first)
		const secondValue = sortValue(second)

		if (firstValue === undefined || secondValue === undefined) {
			return Number(firstValue === undefined) - Number(secondValue === undefined)
		}

		return sign * compareValues(firstValue, secondValue)
	})
}

export const nextSort = (
	current: TableSort | undefined,
	column: string,
	firstDirection: SortDirection,
): TableSort => {
	if (current?.column !== column) return { column, direction: firstDirection }

	return { column, direction: current.direction === "asc" ? "desc" : "asc" }
}

// Up and down step through the rows and stop at either end; with nothing chosen, either key chooses the first row.
export const stepSelection = <Id>(
	ids: ReadonlyArray<Id>,
	selected: Id | undefined,
	key: "next" | "previous" | "first" | "last",
): Id | undefined => {
	if (ids.length === 0) return undefined

	const index = selected === undefined ? -1 : ids.indexOf(selected)

	switch (key) {
		case "first":
			return ids[0]
		case "last":
			return ids[ids.length - 1]
		case "next":
			return index === -1 ? ids[0] : ids[Math.min(index + 1, ids.length - 1)]
		case "previous":
			return index === -1 ? ids[0] : ids[Math.max(index - 1, 0)]
		default: {
			const exhaustive: never = key

			return exhaustive
		}
	}
}
