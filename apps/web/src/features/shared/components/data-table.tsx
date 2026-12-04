import { ArrowDown, ArrowUp } from "lucide-react"
import { type KeyboardEvent, type ReactNode, useRef, useState } from "react"
import { nextSort, type SortValue, sortRows, type TableSort } from "@/features/shared/table-sort"
import { cn } from "@/lib/utils"

export interface DataColumn<Row> {
	readonly id: string
	readonly header: string
	readonly cell: (row: Row) => ReactNode
	readonly sortValue?: (row: Row) => SortValue
	readonly align?: "start" | "end"
	// Classes for the column's header and cells, such as a width, or a container query that hides the column in a narrow table.
	readonly className?: string
}

export type SelectedBy = "pointer" | "keyboard"

interface DataTableProps<Row> {
	label: string
	rows: ReadonlyArray<Row>
	rowKey: (row: Row) => string
	columns: ReadonlyArray<DataColumn<Row>>
	// The row as one item of the list that a table narrower than 28rem turns into.
	item: (row: Row) => ReactNode
	selectedKey: string | undefined
	onSelect: (key: string, selectedBy: SelectedBy) => void
	onClear: () => void
}

const sortedRows = <Row,>(
	rows: ReadonlyArray<Row>,
	columns: ReadonlyArray<DataColumn<Row>>,
	sort: TableSort | undefined,
) => {
	const sortValueOf = columns.find((column) => column.id === sort?.columnId)?.sortValue

	if (sort === undefined || sortValueOf === undefined) return rows

	return sortRows(rows, sortValueOf, sort.direction)
}

interface HeaderProps<Row> {
	column: DataColumn<Row>
	sort: TableSort | undefined
	onSort: (columnId: string) => void
}

function Header<Row>(props: HeaderProps<Row>) {
	const { column, sort } = props
	const direction = sort?.columnId === column.id ? sort.direction : undefined
	const Arrow = direction === "descending" ? ArrowDown : ArrowUp

	return (
		<th
			scope="col"
			aria-sort={direction ?? "none"}
			className={cn(
				"h-9 px-2 text-xs font-medium text-muted-foreground first:pl-3 last:pr-3",
				column.align === "end" ? "text-right" : "text-left",
				column.className,
			)}
		>
			{column.sortValue === undefined ? (
				column.header
			) : (
				<button
					type="button"
					className={cn(
						"inline-flex h-9 items-center gap-1 hover:text-foreground focus-visible:underline focus-visible:outline-none",
						column.align === "end" && "flex-row-reverse",
						direction !== undefined && "text-foreground",
					)}
					onClick={() => props.onSort(column.id)}
				>
					{column.header}
					<Arrow aria-hidden className={cn("size-3.5", direction === undefined && "invisible")} />
				</button>
			)}
		</th>
	)
}

// A list of rows to pick from: sortable columns, the selected row marked, arrow keys move the selection, and Escape clears it. Under 28rem wide the table turns into a plain list.
export function DataTable<Row>(props: DataTableProps<Row>) {
	const [sort, setSort] = useState<TableSort | undefined>(undefined)
	const rowElements = useRef(new Map<string, HTMLTableRowElement>())
	const rows = sortedRows(props.rows, props.columns, sort)
	const keys = rows.map(props.rowKey)
	const focusKey =
		props.selectedKey !== undefined && keys.includes(props.selectedKey)
			? props.selectedKey
			: keys[0]

	const move = (from: string, event: KeyboardEvent<HTMLTableRowElement>) => {
		if (event.key === "Escape") {
			event.preventDefault()
			props.onClear()

			return
		}

		const index = keys.indexOf(from)
		const target = (() => {
			switch (event.key) {
				case "ArrowDown":
					return keys[Math.min(keys.length - 1, index + 1)]
				case "ArrowUp":
					return keys[Math.max(0, index - 1)]
				case "Home":
					return keys[0]
				case "End":
					return keys.at(-1)
				case "Enter":
				case " ":
					return from
				default:
					return undefined
			}
		})()

		if (target === undefined) return

		event.preventDefault()
		props.onSelect(target, "keyboard")
		rowElements.current.get(target)?.focus()
	}

	return (
		<div className="@container/table">
			<table
				aria-label={props.label}
				className="hidden w-full table-fixed border-collapse text-sm @md/table:table"
			>
				<thead className="border-b xl:sticky xl:top-0 xl:z-10 xl:bg-background">
					<tr>
						{props.columns.map((column) => (
							<Header
								key={column.id}
								column={column}
								sort={sort}
								onSort={(columnId) => setSort(nextSort(sort, columnId))}
							/>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map((row) => {
						const key = props.rowKey(row)
						const selected = key === props.selectedKey

						return (
							<tr
								key={key}
								ref={(element) => {
									if (element) rowElements.current.set(key, element)
									else rowElements.current.delete(key)
								}}
								aria-selected={selected}
								tabIndex={key === focusKey ? 0 : -1}
								className={cn(
									"cursor-pointer border-b outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
									selected && "bg-selected text-selected-foreground hover:bg-selected",
								)}
								onClick={() => props.onSelect(key, "pointer")}
								onKeyDown={(event) => move(key, event)}
							>
								{props.columns.map((column) => (
									<td
										key={column.id}
										className={cn(
											"h-11 px-2 align-middle first:pl-3 last:pr-3",
											column.align === "end" && "text-right tabular-nums",
											column.className,
										)}
									>
										{column.cell(row)}
									</td>
								))}
							</tr>
						)
					})}
				</tbody>
			</table>
			<ul aria-label={props.label} className="divide-y border-y @md/table:hidden">
				{rows.map((row) => {
					const key = props.rowKey(row)

					return (
						<li key={key}>
							<button
								type="button"
								aria-current={key === props.selectedKey || undefined}
								className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
								onClick={() => props.onSelect(key, "pointer")}
							>
								{props.item(row)}
							</button>
						</li>
					)
				})}
			</ul>
		</div>
	)
}
