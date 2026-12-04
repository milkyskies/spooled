import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react"
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef } from "react"
import {
	nextSort,
	type SortDirection,
	type SortValue,
	sortRows,
	stepSelection,
	type TableSort,
} from "@/features/shared/table-sort"
import { cn } from "@/lib/utils"

export interface TableColumn<Row> {
	readonly key: string
	readonly header: string
	readonly cell: (row: Row) => ReactNode
	readonly sortValue?: (row: Row) => SortValue
	readonly firstDirection?: SortDirection
	readonly align?: "start" | "end"
	// Classes on the header and every cell, such as a width or a container query that hides the column.
	readonly className?: string
}

interface DataTableProps<Row> {
	label: string
	columns: ReadonlyArray<TableColumn<Row>>
	rows: ReadonlyArray<Row>
	rowId: (row: Row) => string
	selectedId: string | undefined
	sort: TableSort | undefined
	empty: ReactNode
	className?: string
	// How one row reads at phone width, where a list stands in for the table. Without it the table shows at every width.
	item?: (row: Row) => ReactNode
	// With no detail panel beside the table, a click opens the row at once; the arrow keys still only move the highlight.
	openOnClick?: boolean
	onSelect: (id: string) => void
	onOpen: (id: string) => void
	onSortChange: (sort: TableSort) => void
}

const stepKeys: Record<string, "next" | "previous" | "first" | "last"> = {
	ArrowDown: "next",
	ArrowUp: "previous",
	Home: "first",
	End: "last",
}

const ariaSort = (sort: TableSort | undefined, key: string) => {
	if (sort?.column !== key) return undefined

	return sort.direction === "asc" ? "ascending" : "descending"
}

function SortMark(props: { direction: SortDirection | undefined }) {
	if (props.direction === "asc") return <ArrowUp aria-hidden className="size-3.5" />
	if (props.direction === "desc") return <ArrowDown aria-hidden className="size-3.5" />

	return <ChevronsUpDown aria-hidden className="size-3.5 opacity-0 group-hover/sort:opacity-60" />
}

// One table for every list page: sortable columns, one chosen row, and the arrow keys to move the choice while the table has focus.
export function DataTable<Row>(props: DataTableProps<Row>) {
	const tableRef = useRef<HTMLTableElement>(null)
	const domId = useId()

	const sortColumn = props.columns.find((column) => column.key === props.sort?.column)
	const sortValue = sortColumn?.sortValue
	const rows =
		props.sort && sortValue ? sortRows(props.rows, sortValue, props.sort.direction) : props.rows
	const ids = rows.map(props.rowId)
	const rowDomId = (id: string) => `${domId}-${id}`
	const selectedShown = props.selectedId !== undefined && ids.includes(props.selectedId)

	useEffect(() => {
		if (props.selectedId === undefined) return

		document.getElementById(rowDomId(props.selectedId))?.scrollIntoView({ block: "nearest" })
	})

	const handleKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
		if (event.key === "Enter" && props.selectedId !== undefined) {
			event.preventDefault()
			props.onOpen(props.selectedId)

			return
		}

		const step = stepKeys[event.key]

		if (step === undefined) return

		event.preventDefault()

		const next = stepSelection(ids, props.selectedId, step)

		if (next !== undefined && next !== props.selectedId) props.onSelect(next)
	}

	const item = props.item

	const choose = (id: string) => {
		if (props.openOnClick) {
			props.onOpen(id)

			return
		}

		props.onSelect(id)
		tableRef.current?.focus({ preventScroll: true })
	}

	return (
		<div className={cn("@container/table min-w-0", props.className)}>
			{item && (
				<ul aria-label={props.label} className="flex flex-col md:hidden">
					{rows.length === 0 && (
						<li className="py-6 text-sm text-muted-foreground">{props.empty}</li>
					)}
					{rows.map((row) => (
						<li key={props.rowId(row)} className="border-b">
							{item(row)}
						</li>
					))}
				</ul>
			)}
			<table
				ref={tableRef}
				// biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: ARIA in HTML allows a grid role on a table, and the grid role is what lets the rows carry aria-selected.
				role="grid"
				aria-label={props.label}
				aria-activedescendant={selectedShown ? rowDomId(props.selectedId ?? "") : undefined}
				tabIndex={0}
				className={cn(
					"w-full table-fixed border-separate border-spacing-0 text-sm outline-none focus-visible:ring-1 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
					props.item && "hidden md:table",
				)}
				onKeyDown={handleKeyDown}
			>
				<thead className="sticky top-[2.8125rem] z-10 bg-background xl:top-0">
					<tr>
						{props.columns.map((column) => (
							<th
								key={column.key}
								scope="col"
								aria-sort={ariaSort(props.sort, column.key)}
								className={cn(
									"border-b px-2 py-1.5 text-xs font-medium text-muted-foreground first:pl-3",
									column.align === "end" ? "text-right" : "text-left",
									column.className,
								)}
							>
								{column.sortValue ? (
									<button
										type="button"
										tabIndex={-1}
										className={cn(
											"group/sort inline-flex items-center gap-1 rounded-sm hover:text-foreground",
											column.align === "end" && "flex-row-reverse",
											props.sort?.column === column.key && "text-foreground",
										)}
										onClick={() =>
											props.onSortChange(
												nextSort(props.sort, column.key, column.firstDirection ?? "asc"),
											)
										}
									>
										{column.header}
										<SortMark
											direction={
												props.sort?.column === column.key ? props.sort.direction : undefined
											}
										/>
									</button>
								) : (
									column.header
								)}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.length === 0 && (
						<tr>
							<td colSpan={props.columns.length} className="px-3 py-6 text-muted-foreground">
								{props.empty}
							</td>
						</tr>
					)}
					{rows.map((row) => {
						const id = props.rowId(row)
						const selected = id === props.selectedId

						return (
							<tr
								key={id}
								id={rowDomId(id)}
								aria-selected={selected}
								className={cn(
									"cursor-default scroll-mt-9",
									selected
										? "bg-selected text-selected-foreground"
										: "hover:bg-muted/60 [&:nth-child(even)]:bg-muted/25",
								)}
								onClick={() => choose(id)}
								onDoubleClick={() => props.onOpen(id)}
							>
								{props.columns.map((column) => (
									<td
										key={column.key}
										className={cn(
											"border-b px-2 py-1.5 align-top first:pl-3",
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
		</div>
	)
}
