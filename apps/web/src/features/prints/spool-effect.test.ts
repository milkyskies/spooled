import { describe, expect, test } from "vitest"
import { moveText, spoolMoves } from "@/features/prints/spool-effect"
import { SpoolCharge } from "@/models/spool-charge"

const black = { id: "black", netGrams: 1000, remainingGrams: 900 }
const marble = { id: "marble", netGrams: 1000, remainingGrams: 2 }

const texts = (
	before: ReadonlyArray<{ spoolId: string; grams: number }>,
	after: ReadonlyArray<{ spoolId: string; grams: number }>,
) =>
	spoolMoves(before, after, [black, marble], []).map((move) => {
		const text = moveText(move)

		return [move.spoolId, text.change, text.limit]
	})

describe("the effect of a correction on each spool", () => {
	test("is nothing while the grams stay", () => {
		expect(texts([{ spoolId: "black", grams: 38 }], [{ spoolId: "black", grams: 38 }])).toEqual([])
	})

	test("takes the difference", () => {
		expect(texts([{ spoolId: "black", grams: 38 }], [{ spoolId: "black", grams: 41 }])).toEqual([
			["black", "loses 3 g more: 900 g to 897 g", undefined],
		])
	})

	test("gives grams back when they go down", () => {
		expect(texts([{ spoolId: "black", grams: 38.1 }], [{ spoolId: "black", grams: 37.9 }])).toEqual(
			[["black", "gets 0.2 g back: 900 g to 900.2 g", undefined]],
		)
	})

	test("moves grams from one spool to another, down to 0 g", () => {
		expect(texts([{ spoolId: "black", grams: 5 }], [{ spoolId: "marble", grams: 5 }])).toEqual([
			["black", "gets 5 g back: 900 g to 905 g", undefined],
			["marble", "loses 5 g: 2 g to 0 g", "It stops at 0 g, 3 g short."],
		])
	})

	test("stops at the full weight", () => {
		expect(texts([{ spoolId: "black", grams: 120 }], [])).toEqual([
			[
				"black",
				"gets 120 g back: 900 g to 1,000 g",
				"It stops at its full weight, and 20 g is not added.",
			],
		])
	})

	test("gives back up to the weight the print found a heavy spool at", () => {
		const heavy = { id: "heavy", netGrams: 1000, remainingGrams: 1010 }
		const before = [{ spoolId: "heavy", grams: 20 }]
		const charge = new SpoolCharge({ spoolId: "heavy", takenGrams: 20, ceilingGrams: 1030 })

		expect(spoolMoves(before, [], [heavy], [charge])).toMatchObject([{ toGrams: 1030 }])
		expect(spoolMoves(before, [], [heavy], [])).toMatchObject([
			{ toGrams: 1010, limit: { kind: "full", droppedGrams: 20 } },
		])
	})

	test("counts from what the print really took", () => {
		const before = [{ spoolId: "marble", grams: 50 }]
		const charge = new SpoolCharge({ spoolId: "marble", takenGrams: 38, ceilingGrams: 1000 })
		const change = (grams: number) =>
			spoolMoves(before, [{ spoolId: "marble", grams }], [marble], [charge]).map(
				(move) => moveText(move).change,
			)

		expect(change(38)).toEqual(["keeps its weight of 2 g"])
		expect(change(39)).toEqual(["loses 1 g more: 2 g to 1 g"])
		expect(change(30)).toEqual(["gets 8 g back: 2 g to 10 g"])
	})

	test("counts from the charge of a spool that the print no longer names", () => {
		const charge = new SpoolCharge({ spoolId: "black", takenGrams: 4, ceilingGrams: 1000 })
		const [move] = spoolMoves([], [{ spoolId: "black", grams: 10 }], [black], [charge])

		expect(move).toMatchObject({ takenGrams: 6, toGrams: 894 })
	})

	test("leaves a deleted spool out", () => {
		expect(texts([{ spoolId: "gone", grams: 5 }], [])).toEqual([
			["gone", "is deleted, so only the print changes", undefined],
		])
	})
})
