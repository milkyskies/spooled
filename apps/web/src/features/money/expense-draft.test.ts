import { describe, expect, it } from "vitest"
import { Expense } from "@/models/expense"
import { changesOf, draftOf, draftProblem } from "./expense-draft"

const printer = new Expense({
	id: "printer",
	spentOn: "2026-02-10",
	category: "equipment",
	description: "X2D printer",
	vendor: "Bambu Lab",
	amountYen: 135_311,
	depreciationYears: 3,
})

describe("changesOf", () => {
	it("sends nothing when nothing changed", () => {
		expect(changesOf(printer, draftOf(printer))).toBeUndefined()
	})

	it("sends only the changed fields", () => {
		const draft = { ...draftOf(printer), amountYen: "130000", description: " X2D printer " }

		expect(changesOf(printer, draft)).toEqual({ amountYen: 130_000 })
	})

	it("clears the shop and the years when their boxes are emptied", () => {
		const draft = { ...draftOf(printer), vendor: " ", depreciationYears: "" }

		expect(changesOf(printer, draft)).toEqual({ vendor: null, depreciationYears: null })
	})
})

describe("draftProblem", () => {
	it("accepts the expense as it stands", () => {
		expect(draftProblem(draftOf(printer))).toBeUndefined()
	})

	it("refuses an amount that is not whole yen", () => {
		expect(draftProblem({ ...draftOf(printer), amountYen: "12.5" })).toBeDefined()
	})

	it("refuses zero years", () => {
		expect(draftProblem({ ...draftOf(printer), depreciationYears: "0" })).toBeDefined()
	})
})
