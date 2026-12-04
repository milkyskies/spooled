import { ArrowDown, ArrowUp } from "lucide-react"
import { type KeyboardEvent, type ReactNode, useId, useRef } from "react"
import { cn } from "@/lib/utils"

export type SortDirection = "asc" | "desc"

export interface DataColumn<Row, Key extends string> {
	readonly key: Key
	readonly header: string
	readonly cell: (row: Row) => ReactNode
	readonly align?: "start" | "end"
	// Width and other classes for the column's header and cells. The table lays out fixed, so a column without a width takes the room the others leave.
	readonly className?: string
	readonly sortable?: boolean
	// A column the table drops when it is narrower than 36rem, such as beside a detail panel that shows the same value.
	readonly secondary?: boolean
}

export interface DataSort<Key extends string> {
	readonly key: Key
	readonly direction: SortDirection
}

interface DataTableProps<Row, Key extends string> {
	label: string
	columns: ReadonlyArray<DataColumn<Row, Key>>
	rows: ReadonlyArray<Row>
	rowId: (row: Row) => string
	selectedId: string | undefined
	onSelect: (row: Row) => void
	sort?: DataSort<Key>
	onSort?: (key: Key) => void
}

const secondaryClass = "hidden @min-[36rem]:table-cell"

const ariaSort = (direction: SortDirection) => (direction === "asc" ? "ascending" : "descending")

// A list page's table: a click or the up and down keys select a row, and a header with sortable set sorts by its column.
export function DataTable<Row, Key extends string>(props: DataTableProps<Row, Key>) {
	const table = useRef<HTMLTableElement>(null)
	const idPrefix = useId()
	const rowDomId = (row: Row) => `${idPrefix}-${props.rowId(row)}`
	const selectedIndex = props.rows.findIndex((row) => props.rowId(row) === props.selectedId)
	const selected = props.rows[selectedIndex]

	const move = (event: KeyboardEvent<HTMLTableElement>) => {
		const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0

		if (step === 0 || props.rows.length === 0) return

		event.preventDefault()

		const next =
			selectedIndex === -1 ? 0 : Math.min(props.rows.length - 1, Math.max(0, selectedIndex + step))
		const row = props.rows[next]

		if (row === undefined) return

		props.onSelect(row)
		table.current
			?.querySelector(`[id="${CSS.escape(rowDomId(row))}"]`)
			?.scrollIntoView({ block: "nearest" })
	}

	return (
		<div className="@container">
			<table
				ref={table}
				// biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: A table with selectable rows is the ARIA data grid pattern, and its rows carry aria-selected.
				role="grid"
				aria-label={props.label}
				aria-activedescendant={selected === undefined ? undefined : rowDomId(selected)}
				tabIndex={0}
				onKeyDown={move}
				className="w-full table-fixed border-separate border-spacing-0 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
			>
				<thead>
					<tr>
						{props.columns.map((column) => {
							const sorted = props.sort?.key === column.key ? props.sort : undefined
							const Arrow = sorted?.direction === "asc" ? ArrowUp : ArrowDown

							return (
								<th
									key={column.key}
									scope="col"
									aria-sort={sorted === undefined ? undefined : ariaSort(sorted.direction)}
									className={cn(
										"sticky top-0 z-10 border-b bg-background px-2 py-1.5 text-xs font-normal text-muted-foreground",
										column.align === "end" ? "text-right" : "text-left",
										column.secondary && secondaryClass,
										column.className,
									)}
								>
									{column.sortable && props.onSort ? (
										<button
											type="button"
											onClick={() => props.onSort?.(column.key)}
											className={cn(
												"inline-flex min-h-8 cursor-pointer items-center gap-1 hover:text-foreground",
												sorted !== undefined && "font-medium text-foreground",
											)}
										>
											{column.header}
											{sorted !== undefined && <Arrow aria-hidden className="size-3.5" />}
										</button>
									) : (
										column.header
									)}
								</th>
							)
						})}
					</tr>
				</thead>
				<tbody>
					{props.rows.map((row) => {
						const isSelected = props.rowId(row) === props.selectedId

						return (
							<tr
								key={props.rowId(row)}
								id={rowDomId(row)}
								aria-selected={isSelected}
								onClick={() => {
									props.onSelect(row)
									table.current?.focus({ preventScroll: true })
								}}
								className={cn(
									"cursor-pointer",
									isSelected ? "bg-selected text-selected-foreground" : "hover:bg-muted",
								)}
							>
								{props.columns.map((column) => (
									<td
										key={column.key}
										className={cn(
											"border-b px-2 py-2 align-middle",
											column.align === "end" && "text-right",
											column.secondary && secondaryClass,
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
		</div>
	)
}
