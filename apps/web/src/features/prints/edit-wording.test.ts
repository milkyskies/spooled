import { describe, expect, test } from "vitest"
import {
	changeLine,
	isStale,
	noticeText,
	saveProblem,
	stockText,
} from "@/features/prints/edit-wording"
import { examplePrintJob } from "@/features/prints/example-print-job"
import { namesFor, spoolChoiceText } from "@/features/prints/spool-names"
import { PrintJobEdit } from "@/models/print-job-edit"
import { ApiFailure } from "@/services/api/api-failure"

const spoolId = "019ab000-0000-7000-8000-00000000000a"

const names = namesFor({
	job: examplePrintJob(),
	spools: [],
	filaments: [{ key: "pla-black", name: "PLA black" }],
	products: [{ sku: "HOOK-1", title: "Wall hook" }],
	nozzles: [{ key: "left-04", name: "Left 0.4" }],
	beds: [],
})

const edit = PrintJobEdit.fromApi({
	id: "019ab000-0000-7000-8000-0000000000e1",
	printJobId: "019ab000-0000-7000-8000-000000000001",
	actor: "web",
	at: "2026-12-01T05:00:00.000Z",
	changes: [
		{ field: "outcome", from: "failed", to: "success" },
		{ field: "purpose", from: "test", to: "stock" },
		{ field: "finishedAt", from: null, to: "2026-12-01T04:00:00.000Z" },
		{ field: "minutes", from: 60, to: null },
		{ field: "notes", from: null, to: "weighed" },
		{ field: "leftNozzle", from: null, to: "left-04" },
		{ field: "needsReview", from: true, to: false },
		{
			field: "items",
			from: [],
			to: [
				{
					productId: "019ab000-0000-7000-8000-0000000000f1",
					productSku: "HOOK-1",
					quantity: 4,
				},
			],
		},
		{ field: "grams", spoolId, from: 38, to: null },
		{ field: "gramsEstimate", from: "plate", to: null },
	],
	spoolWeights: [],
	stock: [],
	notices: [],
})

describe("the history", () => {
	test("gives every change its old and new value", () => {
		const lines = edit.changes.map((change) => {
			const { label, from, to } = changeLine(change, names)

			return `${label}: ${from} to ${to}`
		})

		expect(lines).toEqual([
			"Result: Failed to Finished",
			"Purpose: a test to for stock",
			"End: Not known to Tue 1 Dec 2026, 13:00",
			"Took: 1 h 00 m to Not known",
			"Notes: None to weighed",
			"Left nozzle: Not known to Left 0.4",
			"Details: Needed to Complete",
			"Finished items: None to 4 × Wall hook",
			"PLA black: 38 g to Not used",
			"Grams: Estimated from the plate to Not an estimate",
		])
	})

	test("says what stock and the notices did", () => {
		expect(stockText({ productSku: "HOOK-1", quantity: -2 }, names)).toBe(
			"2 × Wall hook taken out of stock",
		)
		expect(noticeText({ _tag: "SpoolFloored", spoolId, missingGrams: 3 }, names)).toBe(
			"PLA black stopped at 0 g, 3 g short.",
		)
		expect(noticeText({ _tag: "ItemsUnknown" }, names)).toBe(
			"No finished items are known, so nothing was added to stock.",
		)
		expect(noticeText({ _tag: "ItemsMoved", productSkus: ["HOOK-1"] }, names)).toBe(
			"Finished sets changed, so the items of Wall hook moved between runs of the set.",
		)
	})
})

describe("a save that did not work", () => {
	test("counts the items that are gone", () => {
		const refused = new ApiFailure(422, {
			kind: "StockAlreadyGone",
			message: "Some items are no longer in stock",
			retry: "after-fix",
			detail: { shortages: [{ productSku: "HOOK-1", missing: 2 }] },
		})

		expect(saveProblem(refused, names).lines).toEqual(["Wall hook, 2 missing"])
		expect(isStale(refused)).toBe(false)
	})

	test("names the products of a set whose result stays", () => {
		const refused = new ApiFailure(409, {
			kind: "SetResultLocked",
			message: "The set result is locked",
			retry: "never",
			detail: { productSkus: ["HOOK-1"] },
		})

		expect(saveProblem(refused, names).lines).toEqual(["Wall hook"])
	})

	test("tells a print that changed from a save that failed", () => {
		const changed = new ApiFailure(409, {
			kind: "PrintJobChanged",
			message: "The print changed since it was read",
			retry: "after-fix",
		})
		const broken = new ApiFailure(500, {
			kind: "Bug",
			message: "spooled hit a bug and could not finish",
			retry: "after-fix",
			fix: "The failure log has the details",
		})

		expect(isStale(changed)).toBe(true)
		expect(isStale(broken)).toBe(false)
		expect(saveProblem(broken, names)).toEqual({
			title: "Not saved. spooled hit a bug and could not finish",
			lines: ["The failure log has the details"],
		})
	})
})

test("a spool is named with its slot and what is left", () => {
	expect(
		spoolChoiceText({ id: spoolId, remainingGrams: 897.5 }, names, [{ slot: "A1", spoolId }]),
	).toBe("PLA black, slot A1, 897.5 g left")
	expect(names.spool("019ab000-0000-7000-8000-0000000000ff")).toBe("A deleted spool")
})
