import { Option } from "effect"
import { PNG } from "pngjs"
import type { SlotMapping } from "../models/command"
import { dominantColour, hex, isPaintedGreen, labelKey, type TextLine } from "./screen-text"

// The only printer the driver sends to. Studio lists it by its name, with "(LAN)" after it in LAN mode.
export const printerName = "talos"

// Every pattern here reads a label key, with its spaces removed.
const normalise = labelKey

// Slot labels as Studio's transition_tridid writes them: AMS slots A1 to D4 and beyond, AMS HT units HT-A to HT-H, AMS lite Q1 to Q4, the external spool Ext, Ext-L or Ext-R, a hotend rack's numbered feeds, and "-" for a filament Studio could not map.
const slotLabel = /^(?:[a-h]\d{1,2}|ht-[a-h]|q[1-4]|ext(?:-[lr])?|\d{1,2}(?:-ext)?|[a-h]|-)$/u

// Each slot box ends in a dropdown arrow, which RapidOCR may read as a character, such as "A2~" on Linux. Only these trailing characters are dropped; anything else still fails the strict match.
const dropdownArrow = /[\s~vV⌄˅∨>]+$/u

const slotText = (line: TextLine) => line.text.replace(dropdownArrow, "").trim()

const isSlot = (line: TextLine) => slotLabel.test(normalise(slotText(line)))

const findTitled = (lines: ReadonlyArray<TextLine>, pattern: RegExp) =>
	Option.fromNullishOr(lines.find((line) => pattern.test(normalise(line.text))))

// The Send button. The window's title bar reads "Send print job", which this does not match.
export const findSendButton = (lines: ReadonlyArray<TextLine>) => findTitled(lines, /^send$/u)

export const showsPrinter = (lines: ReadonlyArray<TextLine>) =>
	lines.some((line) => new RegExp(`^${printerName}(\\(lan\\))?$`, "u").test(normalise(line.text)))

// Studio shows these while it is still talking to the printer, and fills in the mapping afterwards.
const syncing = /^(synchronizingdeviceinformation|connectingtoserver)/u

export const isSyncing = (lines: ReadonlyArray<TextLine>) =>
	lines.some((line) => syncing.test(normalise(line.text)) && !/timeout/u.test(normalise(line.text)))

// Statuses from Studio's PrePrintChecker that stop a send. Each is shown as the reason a send fails.
const blocking = [
	/timeout/u,
	/nologinaccount/u,
	/busyonotherprintjob/u,
	/notallfilamentsusedinslicingaremapped/u,
	/donotmix-usetheextwithams/u,
	/amsissettingup/u,
	/storageneedstobeinserted/u,
	/slicingresultofthecurrentplateisinvalid/u,
	/failedtosendtheprintjob/u,
]

export const blockingStatus = (lines: ReadonlyArray<TextLine>) =>
	Option.fromNullishOr(
		lines.find((line) => blocking.some((pattern) => pattern.test(normalise(line.text)))),
	).pipe(Option.map((line) => line.text.trim()))

export const sendFailed = (lines: ReadonlyArray<TextLine>) =>
	findTitled(lines, /failedtosendtheprintjob/u).pipe(Option.map((line) => line.text.trim()))

// Studio paints an enabled Send button in its green and a disabled one in grey.
export const sendEnabled = (png: Uint8Array, button: TextLine) => isPaintedGreen(png, button)

// A notice line of the dialog, such as Flow Dynamics Calibration's "the last calibration value will be reused". It is information, not a filament name.
const isNotice = (line: TextLine) => /calibrat/iu.test(line.text)

// A notice can wrap onto lines that do not say "calibrat". Names are short, so near a notice a long line is taken for the notice.
const longestName = 40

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
	const names = area.filter((line) => !isSlot(line) && !isNotice(line))
	const notices = area.filter(isNotice)
	const above = (line: TextLine, slot: TextLine) =>
		line.y < slot.y && slot.y - line.y < slot.height * 4

	const mapping = slots.flatMap((slot) => {
		const slotCenter = slot.x + slot.width / 2
		const nearNotice = notices.some((notice) => above(notice, slot))
		const name = names
			.filter(
				(line) =>
					!(nearNotice && line.text.trim().length > longestName) &&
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
				slot: slotText(slot),
			},
		]
	})

	return mapping.length === 0 ? Option.none() : Option.some(mapping)
}
