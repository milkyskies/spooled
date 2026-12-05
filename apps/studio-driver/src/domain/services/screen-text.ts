import { Data, Option, Schema } from "effect"
import { PNG } from "pngjs"
import { type DeviceVerb, SlotName } from "../models/command"
import { infoDialogTitle } from "../models/studio-window"

// A line of text read from a window screenshot. The box is in the screenshot's own pixels, origin top left.
export const TextLine = Schema.Struct({
	text: Schema.String,
	x: Schema.Number,
	y: Schema.Number,
	width: Schema.Number,
	height: Schema.Number,
})
export type TextLine = typeof TextLine.Type

export type ImageSize = { readonly width: number; readonly height: number }

// A rectangle of a screenshot in its own pixels, origin top left.
export type Region = {
	readonly x: number
	readonly y: number
	readonly width: number
	readonly height: number
}

const normalise = (text: string) => text.trim().replace(/\s+/gu, " ").toLowerCase()

// RapidOCR sometimes drops a space ("Printplate") or adds one ("Prin ting Progress"), so labels match with every space and the case ignored.
export const labelKey = (text: string) => text.replace(/\s+/gu, "").toLowerCase()

export const sameLabel = (text: string, label: string) => labelKey(text) === labelKey(label)

export const findLabelLine = (lines: ReadonlyArray<TextLine>, label: string) =>
	Option.fromNullishOr(lines.find((line) => sameLabel(line.text, label)))

const center = (line: TextLine) => ({ x: line.x + line.width / 2, y: line.y + line.height / 2 })

// The tab bar is drawn by Studio, not exposed to accessibility, so the Device tab is found by its text along the top of the window. The tab's icon reads as a stray letter in front of the word.
export const findDeviceTab = (lines: ReadonlyArray<TextLine>, image: ImageSize) =>
	Option.fromNullishOr(
		lines
			.filter((line) => /(^|\s)device$/u.test(normalise(line.text)) && line.y < image.height * 0.15)
			.toSorted((a, b) => a.y - b.y)[0],
	)

// Studio draws a chevron before the name, which RapidOCR reads as "〉" or ">". Signed out, the name's place says "No printer".
const printerChevron = /^[\s>›〉»<‹〈«]+/u

const noPrinter = (name: string) => labelKey(name) === "noprinter"

// The selected printer's name sits just above the Status entry of the Device page's side list. Single characters are icons read as letters.
export const readPrinterName = (lines: ReadonlyArray<TextLine>) => {
	const status = lines.find((line) => sameLabel(line.text, "status"))

	if (status === undefined) return Option.none<string>()

	const above = lines
		.filter(
			(line) =>
				line !== status &&
				labelKey(line.text).length > 1 &&
				line.y < status.y &&
				status.y - line.y < status.height * 5 &&
				line.x < status.x + status.width * 3,
		)
		.toSorted((a, b) => b.y - a.y)[0]

	return Option.fromNullishOr(above).pipe(
		Option.map((line) => line.text.replace(printerChevron, "").trim()),
		Option.filter((name) => name !== "" && !noPrinter(name)),
	)
}

export type Point = { readonly x: number; readonly y: number }

// cua-driver 0.1.5 takes a click in the full-resolution pixels of the window's screenshot and divides by the display's backing scale itself. Earlier versions scaled to max_image_dimension, and a click on Studio's 3000 pixel main window then landed at half the distance.
export const toClickSpace = (point: Point): Point => ({
	x: Math.round(point.x),
	y: Math.round(point.y),
})

export const clickPoint = (line: TextLine) => toClickSpace(center(line))

export type DialogAnswer = Data.TaggedEnum<{
	// The button that carries out the command.
	Confirm: { readonly button: TextLine }
	// No button carries out the command. dismiss is a button that closes the dialog without doing anything.
	Refuse: { readonly text: string; readonly dismiss: Option.Option<TextLine> }
}>
export const DialogAnswer = Data.taggedEnum<DialogAnswer>()

// Each pattern reads a label key, with its spaces removed.
const commandWords = (kind: DeviceVerb): RegExp => {
	switch (kind) {
		case "pause":
			return /^pause(print(ing)?)?$/u
		case "resume":
			return /^resume(print(ing)?)?$/u
		case "stop":
			return /^stop(print(ing)?)?$/u
		case "load":
			return /^load(filament)?$/u
		case "unload":
			return /^unload(filament)?$/u
		default: {
			const _exhaustive: never = kind

			return _exhaustive
		}
	}
}

// OK, Yes and Confirm carry out the command only beside a way out. A dialog with OK alone is a message, such as an error.
const genericConfirm = /^(ok|yes|confirm)$/u
const wayOut = /^(cancel|no|keepit(on|off))$/u
const dismissal = /^(ok|cancel|close|no|keepit(on|off))$/u

const isTitle = (line: TextLine) => sameLabel(line.text, infoDialogTitle)

// The dialog's words without its title. Single characters are icons read as letters.
export const dialogText = (lines: ReadonlyArray<TextLine>) =>
	lines
		.filter((line) => !isTitle(line))
		.map((line) => line.text.trim())
		.filter((text) => text.length > 1)
		.join(" ")

export const answerDialog = (lines: ReadonlyArray<TextLine>, kind: DeviceVerb): DialogAnswer => {
	const body = lines.filter((line) => !isTitle(line))
	const word = commandWords(kind)
	const hasWayOut = body.some((line) => wayOut.test(labelKey(line.text)))
	const button = body.find((line) => {
		const text = labelKey(line.text)

		return word.test(text) || (hasWayOut && genericConfirm.test(text))
	})

	if (button !== undefined) return DialogAnswer.Confirm({ button })

	return DialogAnswer.Refuse({
		text: dialogText(lines),
		dismiss: Option.fromNullishOr(body.find((line) => dismissal.test(labelKey(line.text)))),
	})
}

const middleY = (line: TextLine) => line.y + line.height / 2

const findText = (lines: ReadonlyArray<TextLine>, text: string) =>
	Option.fromNullishOr(lines.find((line) => sameLabel(line.text, text)))

const sameRow = (a: TextLine, b: TextLine) =>
	Math.abs(middleY(a) - middleY(b)) < Math.max(a.height, b.height) / 2

// Studio's Control panel is a web page whose accessibility tree WebKit fills in only partly while Studio sits behind other windows, so the speed and the heaters are also read from the screenshot. The speed button sits on the Lamp button's row, left of it.
export const findSpeedLine = (lines: ReadonlyArray<TextLine>) =>
	findText(lines, "lamp").pipe(
		Option.flatMap((lamp) =>
			Option.fromNullishOr(
				lines.find(
					(line) =>
						/^\d{1,3}\s?%$/u.test(line.text.trim()) && line.x < lamp.x && sameRow(line, lamp),
				),
			),
		),
	)

// One heater's row of the Control panel: what it is at, and the target the field holds.
export type HeaterRow = {
	readonly current: number
	readonly target: number
	readonly targetAt: Point
}

// RapidOCR reads the edge of the target box as a second slash, as in "25  / /0".
const heaterNumbers = /(\d{1,3})\s*(?:(?:[/|Il]\s*)+|\s1(?=\d{3}\b))(\d{1,3})/u

const readHeaterRow = (row: ReadonlyArray<TextLine>): Option.Option<HeaterRow> => {
	const pieces = row.toSorted((a, b) => a.x - b.x)
	const text = pieces.map((line) => line.text).join(" ")
	const match = heaterNumbers.exec(text)

	if (match === null) return Option.none()

	const [whole, current = "", target = ""] = match
	const targetMiddle = match.index + whole.length - target.length / 2
	let start = 0

	for (const line of pieces) {
		const end = start + line.text.length

		if (targetMiddle <= end) {
			const share = (targetMiddle - start) / Math.max(1, line.text.length)

			return Option.some({
				current: Number(current),
				target: Number(target),
				targetAt: toClickSpace({ x: line.x + line.width * share, y: middleY(line) }),
			})
		}

		start = end + 1
	}

	return Option.none()
}

// The heater rows run from the Control title down to the Fan button, one row per heater, top to bottom. Vision reads a row as one line or as several, and reads its slash as a bar, an I or a 1.
export const readHeaterRows = (lines: ReadonlyArray<TextLine>): ReadonlyArray<HeaterRow> =>
	Option.match(Option.all([findText(lines, "control"), findText(lines, "fan")]), {
		onNone: () => [],
		onSome: ([control, fan]) => {
			const inPanel = lines
				.filter(
					(line) =>
						line.x >= control.x - control.width &&
						line.y > control.y + control.height &&
						middleY(line) < fan.y,
				)
				.toSorted((a, b) => middleY(a) - middleY(b))
			const rows: Array<Array<TextLine>> = []

			for (const line of inPanel) {
				const row = rows.at(-1)

				if (row?.some((other) => sameRow(other, line))) row.push(line)
				else rows.push([line])
			}

			return rows.flatMap((row) => Option.toArray(readHeaterRow(row)))
		},
	})

const area = (box: Region) => Math.max(0, box.width) * Math.max(0, box.height)

const overlap = (a: Region, b: Region) =>
	area({
		x: Math.max(a.x, b.x),
		y: Math.max(a.y, b.y),
		width: Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x),
		height: Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y),
	})

// The union of a whole-window read and the reads of enlarged crops, all in window pixels. A line from a crop replaces a line of the whole read that it covers by half or more of that line's box.
export const mergeReads = (
	whole: ReadonlyArray<TextLine>,
	crops: ReadonlyArray<ReadonlyArray<TextLine>>,
): ReadonlyArray<TextLine> => {
	const zoomed = crops.flat()
	const kept = whole.filter(
		(line) => !zoomed.some((crop) => overlap(line, crop) >= area(line) / 2 && area(line) > 0),
	)

	return [...kept, ...zoomed]
}

const clamp = (region: Region, image: ImageSize): Option.Option<Region> => {
	const x = Math.max(0, Math.round(region.x))
	const y = Math.max(0, Math.round(region.y))
	const right = Math.min(image.width, Math.round(region.x + region.width))
	const bottom = Math.min(image.height, Math.round(region.y + region.height))

	return right > x && bottom > y
		? Option.some({ x, y, width: right - x, height: bottom - y })
		: Option.none()
}

const zoomMargin = 10

// The Device page's panels that RapidOCR reads badly at scale 1: the Control panel, from its "Control" title down to the Lamp button, and below it the AMS panel, from the slot names down to the row of Auto-refill, Unload and Load. Both run to the window's right edge. A panel whose ends are not read is left out.
export const zoomRegions = (
	lines: ReadonlyArray<TextLine>,
	image: ImageSize,
): ReadonlyArray<Region> =>
	Option.match(Option.all([findText(lines, "control"), findText(lines, "lamp")]), {
		onNone: () => [],
		onSome: ([control, lamp]) => {
			const left = control.x - control.height
			const controlBottom = lamp.y + lamp.height + zoomMargin
			const controlPanel = clamp(
				{
					x: left,
					y: control.y - zoomMargin,
					width: image.width - left,
					height: controlBottom - (control.y - zoomMargin),
				},
				image,
			)
			const feedRow = lines.filter(
				(line) =>
					["auto-refill", "load", "unload"].includes(labelKey(line.text)) && line.y > lamp.y,
			)
			const amsBottom = Math.max(...feedRow.map((line) => line.y + line.height + zoomMargin))
			const amsPanel =
				feedRow.length === 0
					? Option.none<Region>()
					: clamp(
							{
								x: left,
								y: controlBottom,
								width: image.width - left,
								height: amsBottom - controlBottom,
							},
							image,
						)

			return [...Option.toArray(controlPanel), ...Option.toArray(amsPanel)]
		},
	})

// pencil is where Studio draws the pencil that opens Materials Setting, under the material's name. An empty slot draws none.
export type ScreenSlot = {
	readonly at: Point
	readonly material: string
	readonly pencil: Option.Option<Point>
}

// The pencil's centre sits this many pixels below the centre of the material's name, at scale 1, as measured on A2, A3 and Ext on ceres on 2026-12-04.
export const pencilBelowMaterial = 21

const slotNames: ReadonlyArray<SlotName> = SlotName.literals

const centreOf = (line: TextLine): Point => ({
	x: line.x + line.width / 2,
	y: line.y + line.height / 2,
})

// How far a box's centre may sit left or right of its slot name's centre. The boxes are 63 px apart.
const slotColumn = 30

// RapidOCR reads two neighbouring boxes on one row as one line when their words are close, as "Empty Empty" across A2 and A3 on 2026-12-04. Each word gets its share of the line's width by its characters, and the words whose centres lie in the slot's column make the slot's part of the line.
export const partNear = (line: TextLine, x: number): Option.Option<TextLine> => {
	const near = (part: TextLine) => Math.abs(centreOf(part).x - x) <= slotColumn

	if (near(line)) return Option.some(line)

	const perChar = line.text.length > 0 ? line.width / line.text.length : 0
	const words = Array.from(line.text.matchAll(/\S+/gu), (match) => ({
		...line,
		text: match[0],
		x: line.x + (match.index ?? 0) * perChar,
		width: match[0].length * perChar,
	})).filter(near)
	const first = words[0]
	const last = words.at(-1)

	if (first === undefined || last === undefined) return Option.none()

	return Option.some({
		...line,
		text: words.map((word) => word.text).join(" "),
		x: first.x,
		width: last.x + last.width - first.x,
	})
}

// The AMS panel on Linux is painted. Each slot's name ("A1" to "A4", or "Ext") sits above its box, and the box shows its material ("Empty" for an empty slot). The point is the box's centre and never the name: on the Mac the name button re-reads the spool's RFID, which acts on the printer. A slot whose name or box is not read is missing, never guessed from its order.
export const findSlotsOnScreen = (
	lines: ReadonlyArray<TextLine>,
): ReadonlyMap<SlotName, ScreenSlot> => {
	const found = new Map<SlotName, ScreenSlot>()

	for (const slot of slotNames) {
		for (const label of lines.filter((line) => sameLabel(line.text, slot))) {
			const name = centreOf(label)
			const box = lines
				.filter((line) => {
					const below = centreOf(line).y - name.y

					return line !== label && below >= 40 && below <= 110
				})
				.flatMap((line) => Option.toArray(partNear(line, name.x)))
				.toSorted((a, b) => centreOf(a).y - centreOf(b).y)[0]

			if (box === undefined || found.has(slot)) continue

			const material = box.text.trim()
			const centre = centreOf(box)

			found.set(slot, {
				at: toClickSpace(centre),
				material,
				pencil: isEmptySlot(material)
					? Option.none()
					: Option.some(toClickSpace({ x: centre.x, y: centre.y + pencilBelowMaterial })),
			})
		}
	}

	return found
}

// Studio writes "Empty" in a slot that holds no spool.
export const isEmptySlot = (material: string) => sameLabel(material, "Empty")

// Studio's Load and Unload buttons, read by their exact words.
export const findFeedButton = (lines: ReadonlyArray<TextLine>, label: "Load" | "Unload") =>
	findText(lines, label)

const greyFill = 206
const greyTolerance = 8
const greyPadding = 8

// A greyed Load or Unload is filled rgb(206, 206, 206) with grey text. The button counts as greyed when at least 60% of the pixels around its words are that fill.
export const isGreyed = (png: Uint8Array, box: TextLine) => {
	const image = PNG.sync.read(Buffer.from(png))
	const left = Math.max(0, Math.floor(box.x - greyPadding))
	const top = Math.max(0, Math.floor(box.y - greyPadding))
	const right = Math.min(image.width, Math.ceil(box.x + box.width + greyPadding))
	const bottom = Math.min(image.height, Math.ceil(box.y + box.height + greyPadding))
	let grey = 0
	let all = 0

	for (let y = top; y < bottom; y++)
		for (let x = left; x < right; x++) {
			const offset = (y * image.width + x) * 4
			const near = [0, 1, 2].every(
				(channel) => Math.abs((image.data[offset + channel] ?? 0) - greyFill) <= greyTolerance,
			)

			all++

			if (near) grey++
		}

	return all > 0 && grey / all >= 0.6
}

export type Colour = { readonly r: number; readonly g: number; readonly b: number }

// The most common colour inside a box: the background, because the text drawn on it is thin.
export const dominantColour = (image: PNG, box: TextLine): Option.Option<Colour> => {
	const counts = new Map<number, number>()
	const left = Math.max(0, Math.round(box.x))
	const top = Math.max(0, Math.round(box.y))
	const right = Math.min(image.width, Math.round(box.x + box.width))
	const bottom = Math.min(image.height, Math.round(box.y + box.height))

	for (let y = top; y < bottom; y++)
		for (let x = left; x < right; x++) {
			const offset = (y * image.width + x) * 4
			const key =
				((image.data[offset] ?? 0) << 16) |
				((image.data[offset + 1] ?? 0) << 8) |
				(image.data[offset + 2] ?? 0)

			counts.set(key, (counts.get(key) ?? 0) + 1)
		}

	const top1 = [...counts.entries()].toSorted((a, b) => b[1] - a[1])[0]

	if (top1 === undefined) return Option.none()

	const [key] = top1

	return Option.some({ r: (key >> 16) & 255, g: (key >> 8) & 255, b: key & 255 })
}

export const hex = ({ r, g, b }: Colour) =>
	`#${[r, g, b].map((channel) => channel.toString(16).padStart(2, "0")).join("")}`

// Studio fills an enabled button, such as Send, Slice plate or Print plate, with its green, and a disabled one with grey.
const isGreen = ({ r, g, b }: Colour) => g - r > 40 && g - b > 40

const greenIn = (image: PNG, line: TextLine) => Option.exists(dominantColour(image, line), isGreen)

export const isPaintedGreen = (png: Uint8Array, line: TextLine) =>
	greenIn(PNG.sync.read(Buffer.from(png)), line)

// The labels Studio's print button takes. Its drop-down relabels it, and only "Print plate" opens the Send print job dialog for the current plate; "Send" saves the file to the printer's storage instead.
export const printButtonLabels = [
	"Print plate",
	"Print all",
	"Send",
	"Send all",
	"Export plate sliced file",
	"Export all sliced file",
	"Send to BFMC",
	"Send to Multi-device",
]

const printButtonKeys = new Set(printButtonLabels.map(labelKey))

// The print button as a screenshot shows it, where Studio leaves it out of the tree. RapidOCR reads "Print plate" as "Printplate".
export const findPrintLine = (lines: ReadonlyArray<TextLine>) =>
	Option.fromNullishOr(lines.find((line) => printButtonKeys.has(labelKey(line.text))))

const sliceButtonKeys = new Set(["sliceplate", "sliceall"])

// The slice button left of the print button. Its drop-down sets it to Slice plate or Slice all.
export const findSliceButton = (lines: ReadonlyArray<TextLine>) =>
	Option.fromNullishOr(lines.find((line) => sliceButtonKeys.has(labelKey(line.text))))

const sliceProgress = /slicing|\d+%/iu

// What the plate shows: sliced, slicing, ready to slice, or neither button.
export type SliceStatus = Data.TaggedEnum<{
	// Print plate green.
	Sliced: Record<never, never>
	// Slice plate not green, or a line of Studio's progress.
	Slicing: Record<never, never>
	// Slice plate green, Print plate grey, and no progress.
	Idle: { readonly slice: TextLine }
	// Neither button read.
	Unknown: Record<never, never>
}>
export const SliceStatus = Data.taggedEnum<SliceStatus>()

export const sliceStatus = (lines: ReadonlyArray<TextLine>, png: Uint8Array): SliceStatus => {
	const print = findPrintLine(lines)
	const slice = findSliceButton(lines)

	if (Option.isNone(print) && Option.isNone(slice)) return SliceStatus.Unknown()

	const image = PNG.sync.read(Buffer.from(png))

	if (Option.exists(print, (line) => greenIn(image, line))) return SliceStatus.Sliced()

	if (lines.some((line) => sliceProgress.test(line.text))) return SliceStatus.Slicing()

	if (Option.isSome(slice) && greenIn(image, slice.value))
		return SliceStatus.Idle({ slice: slice.value })

	return SliceStatus.Slicing()
}

// Where the 3D canvas starts, as a fraction of the main window's width. On prepare-unsliced.png the sidebar ends at about x 505 of 1918, and the Linux backend fits the main window to 1918 x 1050.
export const canvasLeft = 0.27

// The words drawn on the 3D canvas, such as a slicing error: the lines right of the sidebar and below the slice button.
export const canvasText = (lines: ReadonlyArray<TextLine>, width: number, slice: TextLine) =>
	dialogText(
		lines.filter((line) => line.x >= canvasLeft * width && line.y > slice.y + slice.height),
	)

// At most this many samples a side, so a large window costs no more than a small one.
const flatGrid = 64
const flatTolerance = 12
const flatShare = 0.99

// A capture of one colour: the black Xvfb shows for a window Studio has not painted, or a blank white one. OCR of it reads nothing, which would look like a dialog with no mapping.
export const isFlat = (png: Uint8Array) => {
	const image = PNG.sync.read(Buffer.from(png))
	const columns = Math.min(flatGrid, image.width)
	const rows = Math.min(flatGrid, image.height)
	const at = (index: number, count: number, size: number) =>
		count <= 1 ? 0 : Math.floor((index * (size - 1)) / (count - 1))
	const first = [image.data[0] ?? 0, image.data[1] ?? 0, image.data[2] ?? 0]
	let same = 0

	for (let row = 0; row < rows; row++)
		for (let column = 0; column < columns; column++) {
			const offset =
				(at(row, rows, image.height) * image.width + at(column, columns, image.width)) * 4

			if (
				first.every(
					(value, channel) =>
						Math.abs((image.data[offset + channel] ?? 0) - value) <= flatTolerance,
				)
			)
				same++
		}

	return same >= flatShare * columns * rows
}
