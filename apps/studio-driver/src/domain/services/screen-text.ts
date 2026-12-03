import { Data, Option, Schema } from "effect"
import type { CommandKind } from "../models/command"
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

const normalise = (text: string) => text.trim().replace(/\s+/gu, " ").toLowerCase()

const center = (line: TextLine) => ({ x: line.x + line.width / 2, y: line.y + line.height / 2 })

// The tab bar is drawn by Studio, not exposed to accessibility, so the Device tab is found by its text along the top of the window. The tab's icon reads as a stray letter in front of the word.
export const findDeviceTab = (lines: ReadonlyArray<TextLine>, image: ImageSize) =>
	Option.fromNullishOr(
		lines
			.filter((line) => /(^|\s)device$/u.test(normalise(line.text)) && line.y < image.height * 0.15)
			.toSorted((a, b) => a.y - b.y)[0],
	)

// The selected printer's name sits just above the Status entry of the Device page's side list.
export const readPrinterName = (lines: ReadonlyArray<TextLine>) => {
	const status = lines.find((line) => normalise(line.text) === "status")

	if (status === undefined) return Option.none<string>()

	const above = lines
		.filter(
			(line) =>
				line !== status &&
				line.y < status.y &&
				status.y - line.y < status.height * 5 &&
				line.x < status.x + status.width * 3,
		)
		.toSorted((a, b) => b.y - a.y)[0]

	return Option.fromNullishOr(above).pipe(
		Option.map((line) => line.text.trim()),
		Option.filter((name) => name !== ""),
	)
}

export const findLampLabel = (lines: ReadonlyArray<TextLine>) =>
	Option.fromNullishOr(lines.find((line) => normalise(line.text) === "lamp"))

// A click on a text line lands in cua-driver's click space: the window screenshot scaled down so its long side fits max_image_dimension.
export const clickPoint = (line: TextLine, image: ImageSize, maxImageDimension: number) => {
	const longSide = Math.max(image.width, image.height)
	const scale =
		maxImageDimension > 0 && longSide > maxImageDimension ? maxImageDimension / longSide : 1
	const point = center(line)

	return { x: Math.round(point.x * scale), y: Math.round(point.y * scale) }
}

export type DialogAnswer = Data.TaggedEnum<{
	// The button that carries out the command.
	Confirm: { readonly button: TextLine }
	// No button carries out the command. dismiss is a button that closes the dialog without doing anything.
	Refuse: { readonly text: string; readonly dismiss: Option.Option<TextLine> }
}>
export const DialogAnswer = Data.taggedEnum<DialogAnswer>()

const commandWords = (kind: CommandKind, on: Option.Option<boolean>): ReadonlyArray<RegExp> => {
	switch (kind) {
		case "pause":
			return [/^pause( print(ing)?)?$/u]
		case "resume":
			return [/^resume( print(ing)?)?$/u]
		case "stop":
			return [/^stop( print(ing)?)?$/u]
		case "light":
			return Option.match(on, {
				onNone: () => [/^(still )?turn (it |the lights? )?(on|off)$/u],
				onSome: (wanted) =>
					wanted
						? [/^(still )?turn (it |the lights? )?on$/u]
						: [/^(still )?turn (it |the lights? )?off$/u],
			})
	}
}

// OK, Yes and Confirm carry out the command only beside a way out. A dialog with OK alone is a message, such as an error.
const genericConfirm = /^(ok|yes|confirm)$/u
const wayOut = /^(cancel|no|keep it (on|off))$/u
const dismissal = /^(ok|cancel|close|no)$/u

// The dialog's words without its title. Single characters are icons read as letters.
export const dialogText = (lines: ReadonlyArray<TextLine>) =>
	lines
		.filter((line) => normalise(line.text) !== normalise(infoDialogTitle))
		.map((line) => line.text.trim())
		.filter((text) => text.length > 1)
		.join(" ")

export const answerDialog = (
	lines: ReadonlyArray<TextLine>,
	kind: CommandKind,
	on: Option.Option<boolean>,
): DialogAnswer => {
	const body = lines.filter((line) => normalise(line.text) !== normalise(infoDialogTitle))
	const words = commandWords(kind, on)
	const hasWayOut = body.some((line) => wayOut.test(normalise(line.text)))
	const button = body.find((line) => {
		const text = normalise(line.text)

		return words.some((word) => word.test(text)) || (hasWayOut && genericConfirm.test(text))
	})

	if (button !== undefined) return DialogAnswer.Confirm({ button })

	return DialogAnswer.Refuse({
		text: dialogText(lines),
		dismiss: Option.fromNullishOr(body.find((line) => dismissal.test(normalise(line.text)))),
	})
}
