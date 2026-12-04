// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { type DataColumn, DataTable } from "@/features/shared/components/data-table"

afterEach(cleanup)

interface Fruit {
	readonly id: string
	readonly name: string
}

const fruits: ReadonlyArray<Fruit> = [
	{ id: "a", name: "Apple" },
	{ id: "b", name: "Banana" },
	{ id: "c", name: "Cherry" },
]

const columns: ReadonlyArray<DataColumn<Fruit, "name">> = [
	{ key: "name", header: "Name", sortable: true, cell: (fruit) => fruit.name },
]

function Fruits(props: { onSort?: (key: "name") => void }) {
	const [selected, setSelected] = useState<string | undefined>(undefined)

	return (
		<DataTable
			label="Fruits"
			columns={columns}
			rows={fruits}
			rowId={(fruit) => fruit.id}
			selectedId={selected}
			onSelect={(fruit) => setSelected(fruit.id)}
			sort={{ key: "name", direction: "asc" }}
			onSort={props.onSort ?? (() => {})}
		/>
	)
}

const selectedName = () =>
	screen.getAllByRole("row").find((row) => row.getAttribute("aria-selected") === "true")
		?.textContent

describe("DataTable", () => {
	it("selects a row on a click and moves with the up and down keys", async () => {
		const user = userEvent.setup()
		render(<Fruits />)

		await user.click(screen.getByText("Banana"))
		expect(selectedName()).toBe("Banana")

		await user.keyboard("{ArrowDown}")
		expect(selectedName()).toBe("Cherry")

		await user.keyboard("{ArrowDown}")
		expect(selectedName()).toBe("Cherry")

		await user.keyboard("{ArrowUp}{ArrowUp}")
		expect(selectedName()).toBe("Apple")
	})

	it("starts at the first row when nothing is selected", async () => {
		const user = userEvent.setup()
		render(<Fruits />)

		screen.getByRole("grid", { name: "Fruits" }).focus()
		await user.keyboard("{ArrowDown}")
		expect(selectedName()).toBe("Apple")
	})

	it("sorts by a column when its header is pressed and marks the sorted column", async () => {
		const user = userEvent.setup()
		const onSort = vi.fn()
		render(<Fruits onSort={onSort} />)

		await user.click(screen.getByRole("button", { name: "Name" }))
		expect(onSort).toHaveBeenCalledWith("name")
		expect(screen.getByRole("columnheader", { name: "Name" }).getAttribute("aria-sort")).toBe(
			"ascending",
		)
	})
})
