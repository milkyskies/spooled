import { Option } from "effect"
import { PNG } from "pngjs"
import type { SlotMapping } from "../models/command"
import type { TextLine } from "./screen-text"

// The only printer the driver sends to. Studio lists it by its name, with "(LAN)" after it in LAN mode.
export const printerName = "talos"

const normalise = (text: string) => text.trim().replace(/\s+/gu, " ").toLowerCase()

// Slot labels as Studio's transition_tridid writes them: AMS slots A1 to D4 and beyond, AMS HT units HT-A to HT-H, AMS lite Q1 to Q4, the external spool Ext, Ext-L or Ext-R, a hotend rack's numbered feeds, and "-" for a filament Studio could not map.
const slotLabel = /^(?:[a-h]\d{1,2}|ht-[a-h]|q[1-4]|ext(?:-[lr])?|\d{1,2}(?:-ext)?|[a-h]|-)$/u

const isSlot = (line: TextLine) => slotLabel.test(normalise(line.text))

const findTitled = (lines: ReadonlyArray<TextLine>, pattern: RegExp) =>
	Option.fromNullishOr(lines.find((line) => pattern.test(normalise(line.text))))

// The Send button. The window's title bar reads "Send print job", which this does not match.
export const findSendButton = (lines: ReadonlyArray<TextLine>) => findTitled(lines, /^send$/u)

export const showsPrinter = (lines: ReadonlyArray<TextLine>) =>
	lines.some((line) =>
		new RegExp(`^${printerName}\\s*(\\(lan\\))?$`, "u").test(normalise(line.text)),
	)

// Studio shows these while it is still talking to the printer, and fills in the mapping afterwards.
const syncing = /^(synchronizing device information|connecting to server)\b/u

export const isSyncing = (lines: ReadonlyArray<TextLine>) =>
	lines.some(
		(line) => syncing.test(normalise(line.text)) && !/time ?out/u.test(normalise(line.text)),
	)

// Statuses from Studio's PrePrintChecker that stop a send. Each is shown as the reason a send fails.
const blocking = [
	/time ?out/u,
	/no login account/u,
	/busy on other print job/u,
	/not all filaments used in slicing are mapped/u,
	/do not mix-use the ext with ams/u,
	/ams is setting up/u,
	/storage needs to be inserted/u,
	/slicing result of the current plate is invalid/u,
	/failed to send the print job/u,
]

export const blockingStatus = (lines: ReadonlyArray<TextLine>) =>
	Option.fromNullishOr(
		lines.find((line) => blocking.some((pattern) => pattern.test(normalise(line.text)))),
	).pipe(Option.map((line) => line.text.trim()))

export const sendFailed = (lines: ReadonlyArray<TextLine>) =>
	findTitled(lines, /failed to send the print job/u).pipe(Option.map((line) => line.text.trim()))

type Colour = { readonly r: number; readonly g: number; readonly b: number }

// The most common colour inside a box: the background, because the text drawn on it is thin.
const dominantColour = (image: PNG, box: TextLine): Option.Option<Colour> => {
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

const hex = ({ r, g, b }: Colour) =>
	`#${[r, g, b].map((channel) => channel.toString(16).padStart(2, "0")).join("")}`

// Studio paints an enabled Send button in its green and a disabled one in grey.
export const sendEnabled = (png: Uint8Array, button: TextLine) =>
	Option.exists(
		dominantColour(PNG.sync.read(Buffer.from(png)), button),
		({ r, g, b }) => g - r > 40 && g - b > 40,
	)

// The filament boxes sit between the "Filament" heading and the Send button. Each box shows the filament's type on its colour and, under it, the slot it is mapped to.
export const readMapping = (
	lines: ReadonlyArray<TextLine>,
	png: Uint8Array,
): Option.Option<ReadonlyArray<SlotMapping>> => {
	const heading = findTitled(lines, /^filament$/u)
	const send = findSendButton(lines)

	if (Option.isNone(heading) || Option.isNone(send)) return Option.none()

	const image = PNG.sync.read(Buffer.from(png))
	const area = lines.filter(
		(line) => line.y > heading.value.y + heading.value.height / 2 && line.y < send.value.y,
	)
	const slots = area.filter(isSlot).toSorted((a, b) => a.y - b.y || a.x - b.x)
	const names = area.filter((line) => !isSlot(line))

	const mapping = slots.flatMap((slot) => {
		const slotCenter = slot.x + slot.width / 2
		const name = names
			.filter(
				(line) =>
					line.y < slot.y &&
					slot.y - line.y < slot.height * 4 &&
					Math.abs(line.x + line.width / 2 - slotCenter) < Math.max(line.width, slot.width),
			)
			.toSorted((a, b) => b.y - a.y)[0]

		if (name === undefined) return []

		return [
			{
				filament: name.text.trim(),
				colourHex: dominantColour(image, name).pipe(Option.map(hex)),
				slot: slot.text.trim(),
			},
		]
	})

	return mapping.length === 0 ? Option.none() : Option.some(mapping)
}
