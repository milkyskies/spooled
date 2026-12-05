import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { sendNoticeShot } from "../../test-support/fake-studio"
import {
	sendBusyShot,
	sendGreyShot,
	sendOtherPrinterShot,
	sendReadyShot,
	sendSyncingShot,
} from "../../test-support/print-dialogs"
import { slicedPlates } from "./print-file"
import {
	blockingStatus,
	findSendButton,
	isSyncing,
	readMapping,
	sendEnabled,
	showsPrinter,
} from "./send-dialog"

const sendIsEnabled = (shot: typeof sendReadyShot) =>
	Option.exists(findSendButton(shot.lines), (button) => sendEnabled(shot.png, button))

describe("Studio's Send print job dialog", () => {
	it("pairs each filament with the slot under it and reads its colour", () => {
		expect(readMapping(sendReadyShot.lines, sendReadyShot.png)).toEqual(
			Option.some([
				{ filament: "PLA", colourHex: Option.some("#d32f2f"), slot: "A2" },
				{ filament: "PETG", colourHex: Option.some("#161616"), slot: "Ext" },
			]),
		)
	})

	it("reads no mapping while Studio is still synchronizing", () => {
		expect(isSyncing(sendSyncingShot.lines)).toBe(true)
		expect(readMapping(sendSyncingShot.lines, sendSyncingShot.png)).toEqual(Option.none())
	})

	it("finds talos and notices another printer", () => {
		expect(showsPrinter(sendReadyShot.lines)).toBe(true)
		expect(showsPrinter(sendOtherPrinterShot.lines)).toBe(false)
	})

	it("tells the green Send button from the greyed one, and not from the window title", () => {
		expect(Option.map(findSendButton(sendReadyShot.lines), (line) => line.text)).toEqual(
			Option.some("Send"),
		)
		expect(sendIsEnabled(sendReadyShot)).toBe(true)
		expect(sendIsEnabled(sendGreyShot)).toBe(false)
	})

	it("reads the mapping past the Flow Dynamics Calibration notice, which blocks nothing", () => {
		const notice = (y: number) => [
			{
				text: "If the filament/nozzle of the main extruder hasn't changed, the last calibration value will be reused.",
				x: 60,
				y,
				width: 700,
				height: 14,
			},
			{
				text: "The auxiliary extruder will use the system default value.",
				x: 60,
				y: y + 14,
				width: 420,
				height: 10,
			},
		]
		const below = [...sendReadyShot.lines, ...notice(460)]
		const aboveSlot = [...sendReadyShot.lines, ...notice(378)]
		const plain = readMapping(sendReadyShot.lines, sendReadyShot.png)

		expect(Option.isSome(plain)).toBe(true)
		expect(readMapping(below, sendReadyShot.png)).toEqual(plain)
		expect(readMapping(aboveSlot, sendReadyShot.png)).toEqual(plain)
		expect(blockingStatus(below)).toEqual(Option.none())
		expect(blockingStatus(aboveSlot)).toEqual(Option.none())
	})

	it("reads a slot whose dropdown arrow OCR took for a character, and nothing looser", () => {
		const withSlot = (text: string) =>
			sendReadyShot.lines.map((line) => (line.text === "A2" ? { ...line, text } : line))

		for (const text of ["A2~", "A2 v", "A2V", "A2⌄", "A2˅", "A2∨", "A2>", "A2 ~ "])
			expect(
				Option.map(readMapping(withSlot(text), sendReadyShot.png), (mapping) => mapping[0]?.slot),
			).toEqual(Option.some("A2"))

		expect(
			Option.map(readMapping(withSlot("A2x"), sendReadyShot.png), (mapping) =>
				mapping.map((each) => each.slot),
			),
		).toEqual(Option.some(["Ext"]))
	})

	it("reads the real dialog on Linux past its calibration notice, and leaves Don't show again alone", () => {
		const mapping = readMapping(sendNoticeShot.lines, sendNoticeShot.png)

		expect(
			Option.map(mapping, (slots) => slots.map(({ filament, slot }) => ({ filament, slot }))),
		).toEqual(Option.some([{ filament: "PETG", slot: "A2" }]))
		expect(blockingStatus(sendNoticeShot.lines)).toEqual(Option.none())
		expect(showsPrinter(sendNoticeShot.lines)).toBe(true)
		expect(Option.isSome(findSendButton(sendNoticeShot.lines))).toBe(true)
	})

	it("reads a status that stops the send", () => {
		expect(blockingStatus(sendBusyShot.lines)).toEqual(
			Option.some("The printer is busy on other print job"),
		)
		expect(blockingStatus(sendReadyShot.lines)).toEqual(Option.none())
	})
})

describe("a sliced file's plates", () => {
	it("lists the plates that carry G-code, lowest first", () => {
		expect(
			slicedPlates([
				"Metadata/plate_3.gcode",
				"Metadata/plate_3.gcode.md5",
				"Metadata/plate_1.png",
				"3D/3dmodel.model",
				"Metadata/plate_2.gcode",
			]),
		).toEqual([2, 3])
	})
})
