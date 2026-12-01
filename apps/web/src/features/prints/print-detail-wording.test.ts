import { describe, expect, it } from "vitest"
import { examplePrintJob } from "@/features/prints/example-print-job"
import {
	costRows,
	gramsText,
	missingText,
	momentText,
	notesOf,
} from "@/features/prints/print-detail-wording"

const costsOf = (job: ReturnType<typeof examplePrintJob>) =>
	costRows(job).map((row) => [row.label, row.value])

const withoutGrams = { filaments: [], filamentCostYen: 0, totalCostYen: 4 }

describe("a print with no grams", () => {
	const job = examplePrintJob(withoutGrams)

	it("reads Not recorded", () => {
		expect(gramsText(job.grams)).toBe("Not recorded")
	})

	it("has an Unknown filament and total cost", () => {
		expect(costsOf(job)).toEqual([
			["Filament", "Unknown"],
			["Electricity", "￥4"],
			["Total", "Unknown"],
		])
	})
})

describe("costRows", () => {
	it("says that the total counts the filament alone without minutes", () => {
		const job = examplePrintJob({ minutes: null, electricityCostYen: null, totalCostYen: 25 })

		expect(costsOf(job)).toEqual([
			["Filament", "￥25"],
			["Electricity", "Unknown"],
			["Total", "￥25"],
		])
		expect(costRows(job).at(-1)?.note).toBe("The filament alone, because the minutes are not known")
	})

	it("keeps a real zero", () => {
		expect(costsOf(examplePrintJob({ filamentCostYen: 0 }))[0]).toEqual(["Filament", "￥0"])
	})
})

describe("a print on several spools", () => {
	it("sums the grams", () => {
		const spool = { spoolId: "a", filamentKey: "pla", spoolPriceYen: 1, spoolNetGrams: 1 }
		const job = examplePrintJob({
			filaments: [
				{ ...spool, grams: 12.34 },
				{ ...spool, spoolId: "b", grams: 0.5 },
			],
		})

		expect(gramsText(job.grams)).toBe("12.84 g")
	})
})

describe("momentText", () => {
	it("reads Not known without a moment", () => {
		expect(momentText(undefined)).toBe("Not known")
	})
})

describe("a review note", () => {
	const note = { reviewNote: "Which spool?" }

	it("says what is missing while the print needs details", () => {
		const job = examplePrintJob({ ...note, needsReview: true })

		expect(missingText(job)).toBe("Which spool?")
		expect(notesOf(job)).toEqual([])
	})

	it("stands among the notes afterwards", () => {
		const job = examplePrintJob({ ...note, notes: "Nice." })

		expect(missingText(job)).toBeUndefined()
		expect(notesOf(job)).toEqual(["Nice.", "Which spool?"])
	})
})
