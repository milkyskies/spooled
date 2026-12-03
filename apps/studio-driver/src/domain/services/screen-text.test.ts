import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { devicePageShot, lightDialogShot } from "../../test-support/fake-studio"
import {
	answerDialog,
	clickPoint,
	DialogAnswer,
	findDeviceTab,
	readPrinterName,
	type TextLine,
} from "./screen-text"

const line = (text: string, x: number, y: number): TextLine => ({
	text,
	x,
	y,
	width: 100,
	height: 30,
})

const buttonText = (answer: DialogAnswer) =>
	DialogAnswer.$match(answer, {
		Confirm: ({ button }) => Option.some(button.text),
		Refuse: () => Option.none(),
	})

describe("reading Studio's screen", () => {
	it("finds the Device tab, whose icon reads as a stray letter", () => {
		expect(
			Option.map(findDeviceTab(devicePageShot.lines, devicePageShot), (tab) => tab.text),
		).toEqual(Option.some("E Device"))
	})

	it("reads the selected printer above the Status entry", () => {
		expect(readPrinterName(devicePageShot.lines)).toEqual(Option.some("talos"))
	})

	it("reads no printer when the Device page is not shown", () => {
		expect(readPrinterName([line("Prepare", 200, 90), line("Preview", 480, 90)])).toEqual(
			Option.none(),
		)
	})
})

describe("answering Studio's confirmation", () => {
	it("turns the light off during a print with Still turn it Off", () => {
		const answer = answerDialog(lightDialogShot.lines, "light", Option.some(false))

		expect(buttonText(answer)).toEqual(Option.some("Still turn it Off"))
	})

	it("presses OK when the dialog also offers Cancel", () => {
		const lines = [
			line("Are you sure you want to stop this print?", 300, 130),
			line("OK", 1200, 290),
			line("Cancel", 1400, 290),
		]

		expect(buttonText(answerDialog(lines, "stop", Option.none()))).toEqual(Option.some("OK"))
	})

	it("refuses a message with only OK, quoting it and closing it with OK", () => {
		const lines = [
			line("Bambu Studio info", 230, 48),
			line("The printer is offline.", 300, 130),
			line("OK", 1200, 290),
		]
		const answer = answerDialog(lines, "pause", Option.none())

		expect(answer).toEqual(
			DialogAnswer.Refuse({
				text: "The printer is offline. OK",
				dismiss: Option.some(line("OK", 1200, 290)),
			}),
		)
	})

	it("never turns the light off when it was asked to turn it on", () => {
		expect(buttonText(answerDialog(lightDialogShot.lines, "light", Option.some(true)))).toEqual(
			Option.none(),
		)
	})
})

describe("click space", () => {
	it("scales a wide screenshot down to cua-driver's long side", () => {
		const button = line("Still turn it Off", 1437, 290)

		expect(clickPoint(button, lightDialogShot, 1568)).toEqual({ x: 1342, y: 275 })
	})

	it("keeps a small screenshot's own pixels", () => {
		expect(clickPoint(line("OK", 100, 50), { width: 800, height: 400 }, 1568)).toEqual({
			x: 150,
			y: 65,
		})
	})
})
