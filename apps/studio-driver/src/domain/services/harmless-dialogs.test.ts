import { describe, expect, it } from "@effect/vitest"
import { cancelPrintShot, taskCanceledShot } from "../../test-support/fake-studio"
import { isHarmless, mayBeHarmless } from "./harmless-dialogs"
import { dialogText } from "./screen-text"

describe("the harmless dialogs", () => {
	it("holds the Error window that says the task was canceled", () => {
		expect(isHarmless("Error", dialogText(taskCanceledShot.lines))).toBe(true)
	})

	it("does not hold an Error window with other text", () => {
		expect(isHarmless("Error", "The printer is offline. [0300-1234 000000]")).toBe(false)
	})

	it("does not hold the same text under another title", () => {
		expect(isHarmless("Bambu Studio - Save", dialogText(taskCanceledShot.lines))).toBe(false)
		expect(isHarmless("Cancel print", dialogText(cancelPrintShot.lines))).toBe(false)
	})

	it("reads only windows whose title is on the list", () => {
		expect(mayBeHarmless("Error")).toBe(true)
		expect(mayBeHarmless("Cancel print")).toBe(false)
	})
})
