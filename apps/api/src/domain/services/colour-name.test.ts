import { Option } from "effect"
import { describe, expect, it } from "vitest"
import { colourWord, filamentColourName } from "./colour-name"

describe("colourWord", () => {
	it.each([
		["#000000", "black"],
		["#ffffff", "white"],
		["#808080", "grey"],
		["#5b6579", "blue-grey"],
		["#ff0000", "red"],
		["#0a1a5c", "navy"],
	])("names %s %s", (hex, word) => {
		expect(colourWord(hex)).toEqual(Option.some(word))
	})

	it("gives no word for text that is not a colour", () => {
		expect(colourWord("5B6579")).toEqual(Option.none())
		expect(colourWord("#12345")).toEqual(Option.none())
	})

	it("gives the same word for a colour a step or two apart", () => {
		expect(colourWord("#5b6579")).toEqual(colourWord("#5d6779"))
	})
})

describe("filamentColourName", () => {
	it("adds flecks for a flecked filament", () => {
		expect(filamentColourName(Option.some("#b8b8b8"), Option.some("#333333"))).toEqual(
			Option.some("light grey with flecks"),
		)
	})

	it("names nothing for a filament without a colour", () => {
		expect(filamentColourName(Option.none(), Option.none())).toEqual(Option.none())
	})
})
