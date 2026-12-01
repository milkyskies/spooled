import { describe, expect, test } from "vitest"
import { moveText, spoolMoves } from "@/features/prints/spool-effect"

const black = { id: "black", netGrams: 1000, remainingGrams: 900 }
const marble = { id: "marble", netGrams: 1000, remainingGrams: 2 }

const texts = (
	before: ReadonlyArray<{ spoolId: string; grams: number }>,
	after: ReadonlyArray<{ spoolId: string; grams: number }>,
) =>
	spoolMoves(before, after, [black, marble]).map((move) => {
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

	test("stops at the full weight, and keeps a weight that is already above it", () => {
		expect(texts([{ spoolId: "black", grams: 120 }], [])).toEqual([
			[
				"black",
				"gets 120 g back: 900 g to 1,000 g",
				"It stops at its full weight, and 20 g is not added.",
			],
		])

		const heavy = { id: "heavy", netGrams: 1000, remainingGrams: 1010 }
		const [move] = spoolMoves([{ spoolId: "heavy", grams: 5 }], [], [heavy])

		expect(move).toMatchObject({ toGrams: 1010, limit: { kind: "full", droppedGrams: 5 } })
	})

	test("leaves a deleted spool out", () => {
		expect(texts([{ spoolId: "gone", grams: 5 }], [])).toEqual([
			["gone", "is deleted, so only the print changes", undefined],
		])
	})
})
