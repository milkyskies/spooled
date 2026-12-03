import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { devicePrintingTree, prepareTabTree } from "../../test-support/fake-studio"
import { findButton, parseAxTree } from "./ax-element"

describe("Studio's Device page tree", () => {
	const elements = parseAxTree(devicePrintingTree)

	it("finds Pause, Stop and Lamp by their labels during a print", () => {
		expect(Option.flatMap(findButton(elements, "Pause"), (button) => button.index)).toEqual(
			Option.some(1),
		)
		expect(Option.flatMap(findButton(elements, "Stop"), (button) => button.index)).toEqual(
			Option.some(2),
		)
		expect(Option.flatMap(findButton(elements, "Lamp"), (button) => button.index)).toEqual(
			Option.some(26),
		)
	})

	it("shows no Resume while printing", () => {
		expect(findButton(elements, "Resume")).toEqual(Option.none())
	})

	it("marks greyed-out buttons", () => {
		expect(Option.map(findButton(elements, "Home"), (button) => button.disabled)).toEqual(
			Option.some(true),
		)
		expect(Option.map(findButton(elements, "Lamp"), (button) => button.disabled)).toEqual(
			Option.some(false),
		)
	})

	it("finds none of them on another tab", () => {
		const prepare = parseAxTree(prepareTabTree)

		expect(
			["Pause", "Stop", "Lamp"].map((label) => Option.isSome(findButton(prepare, label))),
		).toEqual([false, false, false])
	})
})
