import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { devicePrintingTree, deviceSkipTree, prepareTabTree } from "../../test-support/fake-studio"
import { findButton, findControl, parseAxTree } from "./ax-element"

describe("Studio's Device page tree", () => {
	const elements = parseAxTree(devicePrintingTree)

	it("finds Pause, Stop and Fan by their labels during a print", () => {
		expect(Option.flatMap(findButton(elements, "Pause"), (button) => button.index)).toEqual(
			Option.some(1),
		)
		expect(Option.flatMap(findButton(elements, "Stop"), (button) => button.index)).toEqual(
			Option.some(2),
		)
		expect(Option.flatMap(findButton(elements, "Fan"), (button) => button.index)).toEqual(
			Option.some(24),
		)
	})

	it("shows no Resume while printing", () => {
		expect(findButton(elements, "Resume")).toEqual(Option.none())
	})

	it("marks greyed-out buttons", () => {
		expect(Option.map(findButton(elements, "Home"), (button) => button.disabled)).toEqual(
			Option.some(true),
		)
		expect(Option.map(findButton(elements, "Fan"), (button) => button.disabled)).toEqual(
			Option.some(false),
		)
	})

	it("finds none of them on another tab", () => {
		const prepare = parseAxTree(prepareTabTree)

		expect(
			["Pause", "Stop", "Fan"].map((label) => Option.isSome(findButton(prepare, label))),
		).toEqual([false, false, false])
	})
})

describe("a control that is a button or a panel", () => {
	const indexOf = (tree: string) =>
		Option.flatMap(findControl(parseAxTree(tree), "Parts Skip"), (control) => control.index)

	it("finds Linux's Parts Skip panel on a real print", () => {
		expect(indexOf(deviceSkipTree)).toEqual(Option.some(51))
	})

	it("prefers a button with the same label", () => {
		expect(indexOf(`${deviceSkipTree}\n- [90] AXButton help="Parts Skip"`)).toEqual(Option.some(90))
	})

	it("skips a panel that cannot be pressed", () => {
		expect(indexOf('- AXGroup help="Parts Skip"\n- [7] AXGroup help="Parts Skip"')).toEqual(
			Option.some(7),
		)
	})

	it("finds nothing for an absent label", () => {
		expect(indexOf(devicePrintingTree)).toEqual(Option.none())
	})
})
