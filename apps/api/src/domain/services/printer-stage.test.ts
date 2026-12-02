import { Option } from "effect"
import { describe, expect, it } from "vitest"
import { stageWords } from "./printer-stage"

describe("the printer's stage", () => {
	it("is named from the table", () => {
		expect(stageWords(7)).toEqual(Option.some("Heating the nozzle"))
		expect(stageWords(10)).toEqual(Option.some("Inspecting the first layer"))
	})

	it("says working with the number for a stage the table lacks", () => {
		expect(stageWords(74)).toEqual(Option.some("Working (stage 74)"))
	})

	it.each([255, -1])("is no stage at %s", (stage) => {
		expect(stageWords(stage)).toEqual(Option.none())
	})
})
