import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { PNG } from "pngjs"
import {
	cancelPrintShot,
	deviceA2BlackShot,
	deviceAllEmptyShot,
	deviceIdleNarrowLines,
	deviceIdleWideShot,
	devicePageLines,
	filamentGroupingShot,
	lightDialogShot,
	prepareUnslicedShot,
	sendBlackShot,
	sendNoticeShot,
	taskCanceledShot,
	unsavedPromptBlackShot,
	unsavedPromptShot,
} from "../../test-support/fake-studio"
import { paint } from "../../test-support/paint"
import {
	answerDialog,
	clickPoint,
	DialogAnswer,
	findDeviceTab,
	findFeedButton,
	findLabelLine,
	findSliceButton,
	findSlotsOnScreen,
	findSpeedLine,
	isEmptySlot,
	isFlat,
	isGreyed,
	isPaintedGreen,
	mergeReads,
	partNear,
	readHeaterRows,
	readPrinterName,
	SliceStatus,
	sliceStatus,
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

describe("the painted AMS panel on Linux", () => {
	const slots = (lines: ReadonlyArray<TextLine>) =>
		[...findSlotsOnScreen(lines)].map(([slot, { material }]) => [slot, material])

	it("reads each slot's material from the box below its name, on the wide window", () => {
		expect(slots(deviceIdleWideShot.lines)).toEqual([
			["A1", "PETG"],
			["A2", "PETG"],
			["A3", "Empty"],
			["A4", "Empty"],
			["Ext", "PLA"],
		])
	})

	it("points at the box, never at the slot's name", () => {
		const lines = deviceIdleWideShot.lines
		const name = lines.find((line) => line.text === "A2")
		const a2 = findSlotsOnScreen(lines).get("A2")

		const ext = findSlotsOnScreen(lines).get("Ext")
		// The boxes as painted in device-idle-wide.png: A2 from (1405, 551) to (1457, 630), Ext from (1723, 551) to (1775, 630). The names sit at y 515 to 535.
		const inside = (point: { x: number; y: number } | undefined, left: number) =>
			point !== undefined && point.x > left && point.x < left + 52 && point.y > 551 && point.y < 630

		expect(inside(a2?.at, 1405)).toBe(true)
		expect(inside(ext?.at, 1723)).toBe(true)
		expect(name !== undefined && a2 !== undefined && a2.at.y - (name.y + name.height) > 30).toBe(
			true,
		)
	})

	it("reads A1 to A4 and no Ext on the narrow window, which cuts Ext off", () => {
		expect([...findSlotsOnScreen(deviceIdleNarrowLines).keys()]).toEqual(["A1", "A2", "A3", "A4"])
	})

	it("splits a line RapidOCR read across two boxes, as Empty Empty across A2 and A3 with every slot empty", () => {
		const lines = deviceAllEmptyShot.lines
		const found = findSlotsOnScreen(lines)
		// The boxes as painted in device-slot-set-empty.png: A2 from (1405, 551) to (1457, 630), A3 from (1468, 551) to (1520, 630).
		const inside = (slot: "A2" | "A3", left: number) => {
			const point = found.get(slot)?.at

			return (
				point !== undefined &&
				point.x > left &&
				point.x < left + 52 &&
				point.y > 551 &&
				point.y < 630
			)
		}

		expect(lines.some((line) => line.text === "Empty Empty")).toBe(true)
		expect(slots(lines)).toEqual([
			["A1", "Empty"],
			["A2", "Empty"],
			["A3", "Empty"],
			["A4", "Empty"],
			["Ext", "PLA"],
		])
		expect(inside("A2", 1405)).toBe(true)
		expect(inside("A3", 1468)).toBe(true)
	})

	it("keeps a material of two words whole when the line sits in one slot's column", () => {
		const line = { text: "PETG HF", x: 1405, y: 582, width: 52, height: 20 }

		expect(Option.map(partNear(line, 1431), (part) => part.text)).toEqual(Option.some("PETG HF"))
		expect(
			Option.map(
				partNear({ ...line, text: "PETG HF Empty", width: 117 }, 1431),
				(part) => part.text,
			),
		).toEqual(Option.some("PETG HF"))
		expect(Option.isNone(partNear(line, 1600))).toBe(true)
	})

	it("puts each filled slot's pencil where device-slot-set-a2.png paints it, and gives an empty slot none", () => {
		const found = findSlotsOnScreen(deviceA2BlackShot.lines)
		// The pencils' pixels as painted in device-slot-set-a2.png, the evidence of both slot-sets on A2 at 17:21 on 2026-12-04: A2 (white on black) from (1426, 602) to (1436, 614), A3 from (1489, 603) to (1499, 614), Ext from (1744, 603) to (1754, 614).
		const onPencil = (slot: "A2" | "A3" | "Ext", left: number, top: number) =>
			Option.exists(
				Option.flatMap(Option.fromNullishOr(found.get(slot)), (box) => box.pencil),
				(point) => point.x >= left && point.x <= left + 10 && point.y >= top && point.y <= 614,
			)

		expect(onPencil("A2", 1426, 602)).toBe(true)
		expect(onPencil("A3", 1489, 603)).toBe(true)
		expect(onPencil("Ext", 1744, 603)).toBe(true)
		expect(found.get("A1")?.material).toBe("Empty")
		expect(found.get("A1")?.pencil).toEqual(Option.none())
		expect(found.get("A4")?.pencil).toEqual(Option.none())
	})

	it("knows an empty slot by Studio's word Empty", () => {
		expect(isEmptySlot("Empty")).toBe(true)
		expect(isEmptySlot("PETG")).toBe(false)
	})

	it("finds no slot whose name has no box below it, and never guesses one from the order", () => {
		const lines = deviceIdleWideShot.lines.filter((line) => line.text !== "PLA")
		const named = deviceIdleWideShot.lines.filter((line) => line.text !== "A3")

		expect(findSlotsOnScreen(lines).has("Ext")).toBe(false)
		expect(findSlotsOnScreen(named).has("A3")).toBe(false)
		expect(findSlotsOnScreen(named).has("A4")).toBe(true)
	})

	it("reads Load and Unload greyed out with no slot selected", () => {
		const load = findFeedButton(deviceIdleWideShot.lines, "Load")
		const unload = findFeedButton(deviceIdleWideShot.lines, "Unload")

		expect(Option.map(load, (line) => isGreyed(deviceIdleWideShot.png, line))).toEqual(
			Option.some(true),
		)
		expect(Option.map(unload, (line) => isGreyed(deviceIdleWideShot.png, line))).toEqual(
			Option.some(true),
		)
	})

	it("reads a Load button filled green or white as not greyed", () => {
		const load = Option.getOrThrow(findFeedButton(deviceIdleWideShot.lines, "Load"))
		const button = { x: 1814, y: 668, width: 82, height: 36 }

		expect(isGreyed(paint(deviceIdleWideShot.png, button, [0, 174, 66]), load)).toBe(false)
		expect(isGreyed(paint(deviceIdleWideShot.png, button, [255, 255, 255]), load)).toBe(false)
	})
})

describe("the Linux Prepare tab of an unsliced plate", () => {
	const lines = prepareUnslicedShot.lines
	const png = prepareUnslicedShot.png

	it("reads the plate as ready to slice, with Slice plate the line at x 1676, y 38", () => {
		const status = sliceStatus(lines, png)

		expect(status._tag).toBe("Idle")
		expect(
			SliceStatus.$match(status, {
				Idle: ({ slice }) => Option.some({ text: slice.text, x: slice.x, y: slice.y }),
				Sliced: () => Option.none(),
				Slicing: () => Option.none(),
				Unknown: () => Option.none(),
			}),
		).toEqual(Option.some({ text: "Slice plate", x: 1676, y: 38 }))
	})

	it("reads Slice plate filled green and Print plate grey", () => {
		const slice = Option.getOrThrow(findLabelLine(lines, "Slice plate"))
		const print = Option.getOrThrow(findLabelLine(lines, "Print plate"))

		expect(print.x).toBe(1817)
		expect(isPaintedGreen(png, slice)).toBe(true)
		expect(isPaintedGreen(png, print)).toBe(false)
	})

	it("finds the slice button by its label", () => {
		expect(Option.map(findSliceButton(lines), (line) => [line.text, line.x])).toEqual(
			Option.some(["Slice plate", 1676]),
		)
		expect(
			Option.map(
				findSliceButton([{ text: "Slice all", x: 1676, y: 38, width: 70, height: 21 }]),
				(line) => line.text,
			),
		).toEqual(Option.some("Slice all"))
	})

	it("finds OK in Studio's Filament grouping dialog", () => {
		expect(
			Option.map(findLabelLine(filamentGroupingShot.lines, "OK"), (line) => [line.x, line.y]),
		).toEqual(Option.some([460, 289]))
	})
})

const whitePng = () => {
	const image = new PNG({ width: 700, height: 660 })

	image.data.fill(255)

	return new Uint8Array(PNG.sync.write(image))
}

describe("a flat capture", () => {
	it("is a black or blank white window, which Studio has not painted yet", () => {
		expect(isFlat(sendBlackShot.png)).toBe(true)
		expect(isFlat(whitePng())).toBe(true)
	})

	it("is never a painted window", () => {
		expect(isFlat(sendNoticeShot.png)).toBe(false)
		expect(isFlat(prepareUnslicedShot.png)).toBe(false)
		expect(isFlat(filamentGroupingShot.png)).toBe(false)
	})
})

describe("the dialogs of the stop on Linux", () => {
	it("answers Cancel print with its Yes, beside its No", () => {
		const answer = answerDialog(cancelPrintShot.lines, "stop")

		expect(buttonText(answer)).toEqual(Option.some("Yes"))
	})

	it("takes the unsaved prompt painted at 05:29 as painted and the one of 00:00 as flat", () => {
		expect(isFlat(unsavedPromptBlackShot.png)).toBe(true)
		expect(isFlat(unsavedPromptShot.png)).toBe(false)
		expect(isFlat(cancelPrintShot.png)).toBe(false)
		expect(isFlat(taskCanceledShot.png)).toBe(false)
	})
})
