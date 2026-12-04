import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react"
import { type KeyboardEvent, type ReactNode, useRef } from "react"
import { type Compare, nextSort, sortRows, type TableSort } from "@/features/shared/table-sort"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"
import { cn } from "@/lib/utils"

export interface TableColumn<Row> {
	readonly key: string
	readonly header: string
	readonly cell: (row: Row) => ReactNode
	readonly compare?: Compare<Row>
	readonly align?: "start" | "end"
	// Widths, and the container width under which a column steps aside.
	readonly className?: string
	readonly hideHeader?: boolean
}

interface DataTableProps<Row> {
	label: string
	rows: ReadonlyArray<Row>
	columns: ReadonlyArray<TableColumn<Row>>
	rowKey: (row: Row) => string
	selectedKey: string | undefined
	sort: TableSort | undefined
	onSortChange: (sort: TableSort) => void
	onSelect: (key: string) => void
	// Up and down choose the row they land on only when a panel beside the table shows the choice; otherwise they move the focus and Enter opens.
	arrowsSelect: boolean
	// How one row reads in the list that stands in for the table at phone width.
	item: (row: Row) => ReactNode
	empty: ReactNode
}

interface SortHeaderProps {
	header: string
	direction: TableSort["direction"] | undefined
	align: "start" | "end"
	onPress: () => void
}

interface SortPickerProps<Row> {
	columns: ReadonlyArray<TableColumn<Row>>
	sort: TableSort | undefined
	onSortChange: (sort: TableSort) => void
}

const ariaSortOf = (direction: TableSort["direction"] | undefined) => direction ?? "none"

function SortHeader(props: SortHeaderProps) {
	const Icon =
		props.direction === undefined
			? ChevronsUpDown
			: props.direction === "ascending"
				? ArrowUp
				: ArrowDown

	return (
		<button
			type="button"
			onClick={props.onPress}
			className={cn(
				"inline-flex min-h-9 items-center gap-1 rounded-sm font-medium hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
				props.align === "end" && "flex-row-reverse",
			)}
		>
			{props.header}
			<Icon
				aria-hidden
				className={cn("size-3.5 shrink-0", props.direction === undefined && "opacity-40")}
			/>
		</button>
	)
}

function SortPicker<Row>(props: SortPickerProps<Row>) {
	const sortable = props.columns.filter((column) => column.compare !== undefined)
	const value = props.sort === undefined ? "" : `${props.sort.column}:${props.sort.direction}`

	if (sortable.length === 0) return null

	return (
		<div className="flex items-center gap-2 text-sm md:hidden">
			<span aria-hidden className="text-muted-foreground">
				Order
			</span>
			<NativeSelect
				aria-label="Order"
				value={value}
				onChange={(event) => {
					const [column, direction] = event.target.value.split(":")

					if (column === undefined) return

					props.onSortChange({
						column,
						direction: direction === "descending" ? "descending" : "ascending",
					})
				}}
			>
				{value === "" && <NativeSelectOption value="">As it comes</NativeSelectOption>}
				{sortable.flatMap((column) => [
					<NativeSelectOption key={`${column.key}:ascending`} value={`${column.key}:ascending`}>
						{column.header}, up
					</NativeSelectOption>,
					<NativeSelectOption key={`${column.key}:descending`} value={`${column.key}:descending`}>
						{column.header}, down
					</NativeSelectOption>,
				])}
			</NativeSelect>
		</div>
	)
}

// A table for a page of records: sortable headers, one chosen row, and up and down to move between rows. At phone width the rows turn into a list.
export function DataTable<Row>(props: DataTableProps<Row>) {
	const rowElements = useRef(new Map<string, HTMLTableRowElement>())
	const sortColumn = props.columns.find((column) => column.key === props.sort?.column)
	const rows = sortRows(props.rows, sortColumn?.compare, props.sort?.direction ?? "ascending")
	const keys = rows.map(props.rowKey)
	const focusKey = keys.includes(props.selectedKey ?? "") ? props.selectedKey : keys[0]

	const move = (event: KeyboardEvent<HTMLTableRowElement>, key: string) => {
		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault()
			props.onSelect(key)

			return
		}

		const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0

		if (step === 0) return

		event.preventDefault()

		const target = keys[keys.indexOf(key) + step]

		if (target === undefined) return

		rowElements.current.get(target)?.focus()

		if (props.arrowsSelect) props.onSelect(target)
	}

	if (rows.length === 0) return props.empty

	return (
		<>
			<SortPicker columns={props.columns} sort={props.sort} onSortChange={props.onSortChange} />
			<ul aria-label={props.label} className="flex flex-col md:hidden">
				{rows.map((row) => (
					<li key={props.rowKey(row)} className="border-t first:border-t-0">
						{props.item(row)}
					</li>
				))}
			</ul>
			<table aria-label={props.label} className="hidden w-full table-fixed text-sm md:table">
				<thead>
					<tr className="border-b text-left text-muted-foreground">
						{props.columns.map((column) => {
							const direction = props.sort?.column === column.key ? props.sort.direction : undefined
							const align = column.align ?? "start"

							return (
								<th
									key={column.key}
									scope="col"
									aria-sort={column.compare === undefined ? undefined : ariaSortOf(direction)}
									className={cn(
										"bg-background px-2 py-1 align-bottom text-xs font-medium xl:sticky xl:top-0 xl:z-10",
										align === "end" && "text-right",
										column.className,
									)}
								>
									{column.hideHeader && <span className="sr-only">{column.header}</span>}
									{!column.hideHeader && column.compare === undefined && (
										<span className="inline-flex min-h-9 items-center">{column.header}</span>
									)}
									{!column.hideHeader && column.compare !== undefined && (
										<SortHeader
											header={column.header}
											direction={direction}
											align={align}
											onPress={() => props.onSortChange(nextSort(props.sort, column.key))}
										/>
									)}
								</th>
							)
						})}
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
								tabIndex={key === focusKey ? 0 : -1}
								aria-selected={selected}
								onClick={() => props.onSelect(key)}
								onKeyDown={(event) => move(event, key)}
								className={cn(
									"cursor-pointer border-b outline-none hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
									selected && "bg-selected text-selected-foreground hover:bg-selected",
								)}
							>
								{props.columns.map((column) => (
									<td
										key={column.key}
										className={cn(
											"px-2 py-1.5 align-middle",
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
		</>
	)
}
