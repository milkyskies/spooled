import { describe, expect, it } from "vitest"
import { designRows, filterRows } from "@/features/designs/design-rows"
import { parseDesignsSearch } from "@/features/designs/designs-search"
import { Design, type DesignStatus } from "@/models/design"
import { PrintJob } from "@/models/print-job"

const design = (name: string, status: DesignStatus, firstOpenTask?: string) =>
	new Design({
		id: "design-id",
		slug: name.toLowerCase(),
		name,
		status,
		openTaskCount: firstOpenTask === undefined ? 0 : 1,
		firstOpenTask,
		notes: undefined,
		pictureUpdatedAt: undefined,
	})

const print = (designSlug: string, startedAt: string) =>
	new PrintJob({
		id: `${designSlug}-${startedAt}`,
		updatedAt: startedAt,
		startedAt: new Date(startedAt),
		finishedAt: undefined,
		minutes: undefined,
		plate: undefined,
		plateId: undefined,
		designSlug,
		outcome: "success",
		purpose: "stock",
		failureReason: undefined,
		notes: undefined,
		source: "manual",
		gramsEstimate: undefined,
		needsDetails: false,
		outsideStart: undefined,
		reviewNote: undefined,
		leftNozzleKey: undefined,
		rightNozzleKey: undefined,
		bedKey: undefined,
		spools: [],
		finishedItems: [],
		filamentCostYen: undefined,
		electricityCostYen: undefined,
		totalCostYen: undefined,
	})

const designs = [
	design("Old", "retired"),
	design("Vase", "selling"),
	design("Coaster", "drafting", "Round the edges"),
]

const names = (rows: ReturnType<typeof designRows>) => rows.map((row) => row.design.name)

describe("design rows", () => {
	it("keeps the board order and finds the newest print of each design", () => {
		const rows = designRows(
			designs,
			[],
			[],
			[print("vase", "2026-11-01T10:00:00Z"), print("vase", "2026-11-20T10:00:00Z")],
		)

		expect(names(rows)).toEqual(["Coaster", "Vase", "Old"])
		expect(rows[1]?.lastPrintedAt?.toISOString()).toBe("2026-11-20T10:00:00.000Z")
		expect(rows[0]?.lastPrintedAt).toBeUndefined()
	})

	it("hides retired designs until the filter asks for them", () => {
		const rows = designRows(designs, [], [], [])

		expect(names(filterRows(rows, {}))).toEqual(["Coaster", "Vase"])
		expect(names(filterRows(rows, { status: "all" }))).toEqual(["Coaster", "Vase", "Old"])
		expect(names(filterRows(rows, { status: "retired" }))).toEqual(["Old"])
	})

	it("finds text in the name or the first open task, and narrows to open tasks", () => {
		const rows = designRows(designs, [], [], [])

		expect(names(filterRows(rows, { find: "edges" }))).toEqual(["Coaster"])
		expect(names(filterRows(rows, { find: "VAS" }))).toEqual(["Vase"])
		expect(names(filterRows(rows, { openTasks: true }))).toEqual(["Coaster"])
	})
})

describe("the address of the Designs screen", () => {
	it("keeps known values and drops the rest", () => {
		expect(
			parseDesignsSearch({
				design: 42,
				status: "selling",
				find: "",
				openTasks: true,
				sort: "printed",
				desc: true,
			}),
		).toEqual({ design: "42", status: "selling", openTasks: true, sort: "printed", desc: true })
		expect(parseDesignsSearch({ status: "lost", sort: "colour", desc: true })).toEqual({})
	})
})
