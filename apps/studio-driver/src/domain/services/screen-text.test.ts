import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { devicePageLines, lightDialogShot } from "../../test-support/fake-studio"
import {
	answerDialog,
	clickPoint,
	DialogAnswer,
	findDeviceTab,
	findSpeedLine,
	mergeReads,
	readHeaterRows,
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

	it("reads the heater targets and the speed off the Control panel, whose slash Vision reads as a bar", () => {
		expect(readHeaterRows(devicePageLines).map((row) => row.target)).toEqual([245, 25, 70, 0])
		expect(Option.map(findSpeedLine(devicePageLines), (line) => line.text)).toEqual(
			Option.some("100%"),
		)
	})

	it("reads a heater's slash that Vision took for a 1", () => {
		const panel = [
			line("Control", 1765, 178),
			line("262", 1869, 285),
			line("1245 °C", 1939, 286),
			line("48", 1869, 377),
			line("/25", 1926, 377),
			line("70", 1830, 463),
			line("/70", 1878, 463),
			line("30", 1830, 554),
			line("/0", 1869, 554),
			line("Fan", 1835, 650),
		]

		expect(readHeaterRows(panel).map((row) => [row.current, row.target])).toEqual([
			[262, 245],
			[48, 25],
			[70, 70],
			[30, 0],
		])
	})

	it("reads a heater row whose target box edge RapidOCR took for a second slash", () => {
		const panel = [
			line("Control", 1315, 88),
			line("25  / /0", 1370, 143),
			line("26  /0", 1370, 187),
			line("23  / 0", 1351, 232),
			line("21 / 0", 1350, 275),
			line("Fan", 1351, 321),
		]

		expect(readHeaterRows(panel).map((row) => [row.current, row.target])).toEqual([
			[25, 0],
			[26, 0],
			[23, 0],
			[21, 0],
		])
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
	it("clicks the centre of a line in the screenshot's own pixels, however wide it is", () => {
		expect(clickPoint(line("Device", 755, 92))).toEqual({ x: 805, y: 107 })
		expect(clickPoint(line("OK", 100, 50))).toEqual({ x: 150, y: 65 })
	})
})

// RapidOCR on Linux drops or adds spaces, as in "Printplate" and "Prin ting Progress".
describe("labels with spaces ignored", () => {
	const line = (text: string, x: number, y = 300) => ({ text, x, y, width: 120, height: 30 })

	it("confirms a stop whose button reads without its space", () => {
		const answer = answerDialog(
			[line("Bambu Studioinfo", 0, 0), line("StopPrinting", 100), line("Cancel", 300)],
			"stop",
		)

		expect(
			DialogAnswer.$match(answer, {
				Confirm: ({ button }) => button.text,
				Refuse: () => "",
			}),
		).toBe("StopPrinting")
	})

	it("closes a warning with Keep it On read as one word, and leaves the title out of its text", () => {
		const answer = answerDialog(
			[
				line("BambuStudio info", 0, 0),
				line("Turning the lights off", 50, 100),
				line("KeepitOn", 100),
				line("Still turn it Off", 300),
			],
			"pause",
		)

		expect(
			DialogAnswer.$match(answer, {
				Confirm: () => Option.none(),
				Refuse: ({ text, dismiss }) => Option.map(dismiss, (button) => `${button.text}|${text}`),
			}),
		).toEqual(Option.some("KeepitOn|Turning the lights off KeepitOn Still turn it Off"))
	})

	it("reads no printer when the Device page says No printer, and drops the chevron before a name", () => {
		expect(readPrinterName([line("> No printer", 48, 84), line("Status", 37, 135)])).toEqual(
			Option.none(),
		)
		expect(readPrinterName([line("〉talos", 65, 166), line("Status", 79, 265)])).toEqual(
			Option.some("talos"),
		)
	})
})

describe("merging the whole read with enlarged reads", () => {
	const box = (text: string, x: number, y: number, width: number, height = 20): TextLine => ({
		text,
		x,
		y,
		width,
		height,
	})

	it("keeps the lines the crops do not cover, and replaces the ones a crop covers by half or more", () => {
		const whole = [box("Control", 1315, 88, 59), box("23", 1351, 232, 30), box("/0", 1374, 233, 29)]
		const crop = [box("23  /0", 1350, 233, 52, 18)]

		expect(mergeReads(whole, [crop]).map((line) => line.text)).toEqual(["Control", "23  /0"])
	})

	it("keeps a whole-read line a crop only grazes", () => {
		const whole = [box("Load", 1835, 676, 39)]
		const crop = [box("pa", 1860, 690, 40)]

		expect(mergeReads(whole, [crop]).map((line) => line.text)).toEqual(["Load", "pa"])
	})
})
