import { PNG } from "pngjs"
import type { TextLine } from "../domain/services/screen-text"
import type { Shot } from "./fake-studio"

type Fill = {
	readonly box: Omit<TextLine, "text">
	readonly colour: readonly [number, number, number]
}

const width = 1400
const height = 1384
const background = [61, 60, 66] as const

// Paints flat rectangles on the dialog's background. Text is not drawn: the fake reader hands back the lines, and only the colours behind them are read from pixels.
const paint = (fills: ReadonlyArray<Fill>) => {
	const image = new PNG({ width, height })

	for (let offset = 0; offset < width * height * 4; offset += 4) {
		image.data[offset] = background[0]
		image.data[offset + 1] = background[1]
		image.data[offset + 2] = background[2]
		image.data[offset + 3] = 255
	}

	for (const { box, colour } of fills)
		for (let y = box.y; y < box.y + box.height; y++)
			for (let x = box.x; x < box.x + box.width; x++) {
				const offset = (y * width + x) * 4

				image.data[offset] = colour[0]
				image.data[offset + 1] = colour[1]
				image.data[offset + 2] = colour[2]
			}

	return new Uint8Array(PNG.sync.write(image))
}

const line = (text: string, x: number, y: number, w: number, h = 28): TextLine => ({
	text,
	x,
	y,
	width: w,
	height: h,
})

const studioGreen = [0, 174, 66] as const
const disabledGrey = [200, 200, 200] as const

type DialogParts = {
	readonly printer?: string
	readonly status?: string
	readonly sendColour?: readonly [number, number, number]
	readonly boxes?: boolean
}

// The Send print job dialog laid out as SelectMachineDialog draws it, at the 2x scale of a 700 by 692 point window: the printer box, the filament boxes, a status line and the Send button. The real dialog has not been seen with content yet, because Studio keeps it hidden and blank between prints.
export const sendDialogShot = ({
	printer = "talos",
	status,
	sendColour = studioGreen,
	boxes = true,
}: DialogParts = {}): Shot => {
	const filamentBoxes = boxes
		? [
				{
					name: line("PLA", 110, 352, 56),
					slot: line("A2", 122, 404, 32),
					colour: [211, 47, 47] as const,
				},
				{
					name: line("PETG", 290, 352, 72),
					slot: line("Ext", 304, 404, 44),
					colour: [22, 22, 22] as const,
				},
			]
		: []
	const send = line("Send", 640, 1266, 64, 30)
	const lines = [
		line("Send print job", 168, 18, 182, 30),
		line("Printer", 60, 120, 90),
		line(printer, 60, 172, 70),
		line("Filament", 60, 300, 100),
		...filamentBoxes.flatMap((box) => [box.name, box.slot]),
		...(status === undefined ? [] : [line(status, 60, 1180, 700)]),
		line("Add to queue", 400, 1266, 160, 30),
		send,
	]
	const fills: Array<Fill> = [
		...filamentBoxes.flatMap((box) => [
			{ box: { x: box.name.x - 40, y: 340, width: 160, height: 50 }, colour: box.colour },
			{
				box: { x: box.name.x - 40, y: 390, width: 160, height: 50 },
				colour: [80, 80, 80] as const,
			},
		]),
		{ box: { x: 560, y: 1250, width: 220, height: 62 }, colour: sendColour },
	]

	return { png: paint(fills), width, height, lines }
}

export const sendReadyShot = sendDialogShot()

export const sendSyncingShot = sendDialogShot({
	status: "Synchronizing device information",
	sendColour: disabledGrey,
	boxes: false,
})

export const sendOtherPrinterShot = sendDialogShot({ printer: "rhea" })

export const sendBusyShot = sendDialogShot({
	status: "The printer is busy on other print job",
	sendColour: disabledGrey,
})

export const sendGreyShot = sendDialogShot({ sendColour: disabledGrey })

// A band across the top keeps the capture from being one colour, as a painted dialog never is. The Linux backend takes a flat capture for a window Studio has not painted.
const messageBand = { box: { x: 0, y: 0, width, height: 200 }, colour: [90, 90, 98] } as const

const messageShot = (lines: ReadonlyArray<TextLine>): Shot => ({
	png: paint([messageBand]),
	width,
	height,
	lines,
})

// The prompt Studio's close_with_confirm shows before it replaces a project with unsaved changes.
export const unsavedProjectShot = messageShot([
	line("The current project has unsaved changes, save it before continue?", 60, 80, 900),
	line("Yes", 700, 300, 50),
	line("No", 800, 300, 40),
	line("Cancel", 900, 300, 90),
])

// A dialog the driver has no answer for, with a way out.
export const unknownDialogShot = messageShot([
	line("A new version of Bambu Studio is available.", 60, 80, 800),
	line("Later", 700, 300, 80),
	line("Cancel", 900, 300, 90),
])

// The note Studio shows when a 3MF carries its own printer or filament presets.
export const customizedPresetShot = messageShot([
	line("The 3mf has following customized filament or printer presets:", 60, 80, 800),
	line("Don't show again", 100, 300, 200),
	line("OK", 900, 300, 40),
])

// The warning SelectMachineDialog raises before sending when a check needs the owner's eye.
export const preprintCheckShot = messageShot([
	line("The nozzle type in the file differs from the printer's nozzle.", 60, 80, 800),
	line("Confirm", 700, 300, 110),
	line("Cancel", 850, 300, 90),
])
