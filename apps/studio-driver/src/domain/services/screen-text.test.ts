import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { devicePageLines, lightDialogShot } from "../../test-support/fake-studio"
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
			Option.map(findDeviceTab(devicePageLines, { width: 3022, height: 1896 }), (tab) => tab.text),
		).toEqual(Option.some("E Device"))
	})

	it("reads the selected printer above the Status entry", () => {
		expect(readPrinterName(devicePageLines)).toEqual(Option.some("talos"))
	})

	it("reads no printer when the Device page is not shown", () => {
		expect(readPrinterName([line("Prepare", 200, 90), line("Preview", 480, 90)])).toEqual(
			Option.none(),
		)
	})
})

describe("answering Studio's confirmation", () => {
	it("refuses Studio's light warning for a pause, quoting it and closing it with Keep it On", () => {
		const answer = answerDialog(lightDialogShot.lines, "pause")

		expect(
			DialogAnswer.$match(answer, {
				Confirm: () => Option.none(),
				Refuse: ({ text, dismiss }) =>
					Option.some({ text, dismiss: Option.map(dismiss, (button) => button.text) }),
			}),
		).toEqual(
			Option.some({
				text: "Turning the lights off during a task will cause the failure of Al monitoring such as spaghetti detection. Please choose carefully. Keep it On Still turn it Off ogress",
				dismiss: Option.some("Keep it On"),
			}),
		)
	})

	it("presses the button named after the command", () => {
		const lines = [
			line("Pause the print?", 300, 130),
			line("Pause", 1200, 290),
			line("Cancel", 1400, 290),
		]

		expect(buttonText(answerDialog(lines, "pause"))).toEqual(Option.some("Pause"))
	})

	it("presses OK when the dialog also offers Cancel", () => {
		const lines = [
			line("Are you sure you want to stop this print?", 300, 130),
			line("OK", 1200, 290),
			line("Cancel", 1400, 290),
		]

		expect(buttonText(answerDialog(lines, "stop"))).toEqual(Option.some("OK"))
	})

	it("refuses a message with only OK, quoting it and closing it with OK", () => {
		const lines = [
			line("Bambu Studio info", 230, 48),
			line("The printer is offline.", 300, 130),
			line("OK", 1200, 290),
		]
		const answer = answerDialog(lines, "pause")

		expect(answer).toEqual(
			DialogAnswer.Refuse({
				text: "The printer is offline. OK",
				dismiss: Option.some(line("OK", 1200, 290)),
			}),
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
