// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { DataTable, type TableColumn } from "@/features/shared/components/data-table"
import type { TableSort } from "@/features/shared/table-sort"

afterEach(cleanup)

interface Row {
	readonly id: string
	readonly grams: number
}

const rows: ReadonlyArray<Row> = [
	{ id: "coaster", grams: 30 },
	{ id: "vase", grams: 120 },
	{ id: "bowl", grams: 60 },
]

const columns: ReadonlyArray<TableColumn<Row>> = [
	{ key: "name", header: "Name", cell: (row) => row.id, sortValue: (row) => row.id },
	{ key: "grams", header: "Grams", cell: (row) => row.grams, sortValue: (row) => row.grams },
]

function Harness(props: { onOpen: (id: string) => void }) {
	const [selected, setSelected] = useState<string>()
	const [sort, setSort] = useState<TableSort>()

	return (
		<DataTable
			label="Things"
			columns={columns}
			rows={rows}
			rowId={(row) => row.id}
			selectedId={selected}
			sort={sort}
			empty="Nothing"
			onSelect={setSelected}
			onOpen={props.onOpen}
			onSortChange={setSort}
		/>
	)
}

const selectedRow = () =>
	screen.getAllByRole("row").find((row) => row.getAttribute("aria-selected") === "true")

describe("a data table", () => {
	it("moves the selection with the arrow keys and opens it with Enter", async () => {
		const open = vi.fn()
		render(<Harness onOpen={open} />)

		await userEvent.click(screen.getByText("vase"))

		expect(selectedRow()?.textContent).toContain("vase")

		await userEvent.keyboard("{ArrowDown}")

		expect(selectedRow()?.textContent).toContain("bowl")

		await userEvent.keyboard("{ArrowDown}{ArrowUp}{ArrowUp}")

		expect(selectedRow()?.textContent).toContain("coaster")

		await userEvent.keyboard("{Enter}")

		expect(open).toHaveBeenCalledWith("coaster")
	})

	it("sorts by a column and flips the direction on a second click", async () => {
		render(<Harness onOpen={() => undefined} />)

		const order = () =>
			screen
				.getAllByRole("row")
				.slice(1)
				.map((row) => row.firstChild?.textContent)

		await userEvent.click(screen.getByRole("button", { name: "Grams" }))

		expect(order()).toEqual(["coaster", "bowl", "vase"])

		await userEvent.click(screen.getByRole("button", { name: "Grams" }))

		expect(order()).toEqual(["vase", "bowl", "coaster"])
	})

	it("opens a row on a click when no panel stands beside the table", async () => {
		const open = vi.fn()
		const select = vi.fn()
		render(
			<DataTable
				label="Things"
				columns={columns}
				rows={rows}
				rowId={(row) => row.id}
				selectedId={undefined}
				sort={undefined}
				empty="Nothing"
				openOnClick
				onSelect={select}
				onOpen={open}
				onSortChange={() => undefined}
			/>,
		)

		await userEvent.click(screen.getByText("vase"))

		expect(open).toHaveBeenCalledWith("vase")
		expect(select).not.toHaveBeenCalled()
	})

	it("lists the rows in the given order for phone width", () => {
		render(
			<DataTable
				label="Things"
				columns={columns}
				rows={rows}
				rowId={(row) => row.id}
				selectedId={undefined}
				sort={{ column: "grams", direction: "desc" }}
				empty="Nothing"
				item={(row) => `item ${row.id}`}
				onSelect={() => undefined}
				onOpen={() => undefined}
				onSortChange={() => undefined}
			/>,
		)

		expect(screen.getByRole("list", { name: "Things" }).textContent).toBe(
			"item vaseitem bowlitem coaster",
		)
	})
})
