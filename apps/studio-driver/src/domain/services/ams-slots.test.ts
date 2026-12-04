import { readFileSync } from "node:fs"
import { describe, expect, it } from "@effect/vitest"
import { Option, Result, Schema } from "effect"
import { parseAxTree } from "../models/ax-element"
import { amsSlots, findPencilLine, findSlotButton } from "./ams-slots"
import { TextLine } from "./screen-text"

const fixture = (name: string) =>
	readFileSync(new URL(`../../../fixtures/${name}`, import.meta.url)).toString("utf8")

// The Device tab of the failed slot-set on 2026-12-04: A1 and A4 empty, A2 and A3 PETG, Ext PLA.
const elements = parseAxTree(fixture("device-slots.tree.md"))
const lines = Schema.decodeUnknownSync(Schema.Array(TextLine))(
	JSON.parse(fixture("device-slots.ocr.json")),
)
const slots = amsSlots(elements)

const slotNamed = (name: string) =>
	Option.getOrThrow(Option.fromNullishOr(slots.find((slot) => slot.slot === name)))

const pencilLineX = (name: string, read = lines) =>
	Result.map(findPencilLine(read, slots, slotNamed(name)), (line) => line.x)

describe("the AMS slots in the Device tab's tree", () => {
	it("lists each slot once, by the button that is the slot and never its name, left to right", () => {
		expect(
			slots.map((slot) => ({
				slot: slot.slot,
				button: slot.button,
				material: Option.getOrUndefined(slot.material),
			})),
		).toEqual([
			{ slot: "A1", button: 73, material: undefined },
			{ slot: "A2", button: 76, material: "PETG" },
			{ slot: "A3", button: 79, material: "PETG" },
			{ slot: "A4", button: 82, material: undefined },
			{ slot: "Ext", button: 85, material: "PLA" },
		])
	})

	it("finds the slot's own button, the later of the two", () => {
		expect(findSlotButton(elements, "A3")).toEqual(Option.some(79))
		expect(findSlotButton(elements, "A1")).toEqual(Option.some(73))
		expect(findSlotButton(elements, "Ext")).toEqual(Option.some(85))
	})
})

describe("the material line the pencil sits under", () => {
	it("takes the second PETG by x for A3, the first for A2, and the one PLA for Ext", () => {
		expect(pencilLineX("A3")).toEqual(Result.succeed(2099))
		expect(pencilLineX("A2")).toEqual(Result.succeed(1969))
		expect(pencilLineX("Ext")).toEqual(Result.succeed(2615))
	})

	it("fails when the screenshot shows a different number of that material than the tree", () => {
		const onePetg = lines.filter((line) => !(line.text === "PETG" && line.x === 2099))

		expect(Result.isFailure(findPencilLine(onePetg, slots, slotNamed("A3")))).toBe(true)
		expect(findPencilLine(onePetg, slots, slotNamed("A2"))).toEqual(
			Result.fail({ wanted: 2, seen: 1 }),
		)
	})
})
