import { Effect, Option } from "effect"
import type { SlotSet } from "../../domain/models/command"
import { badRequest, controlMissing, dialogOpen, printerRefused } from "../../domain/models/failure"
import type { StudioWindow } from "../../domain/models/studio-window"
import { AppControls, type Frame } from "../../domain/services/app-controls"
import { CuaDriver, type Screenshot } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import type { FilamentPreset } from "../../domain/services/preset-files"
import { PresetFiles } from "../../domain/services/preset-files"
import {
	dialogText,
	isEmptySlot,
	type TextLine,
	toClickSpace,
} from "../../domain/services/screen-text"
import { keepCameraStopped } from "./keep-camera-stopped"
import { openDevicePage } from "./open-device-page"
import { refuseOpenDialogs, studioWindows } from "./print-job"
import { findSlot, pressSlot, settingTitle } from "./slot-button"
import { clickLine, findWindow, readWindow, waitFor, waitGone } from "./studio-steps"

export const selectTitle = "Select Filament"
const libraryTitle = "Add to Filament Library?"

// Studio lists a preset in its slot dialog by its alias, the name without the printer and nozzle it was made for.
export const aliasOf = (preset: string) => preset.replace(/\s*@.*$/u, "").trim()

// Select Filament groups presets under their vendor, and under Other when a preset names none.
export const vendorOf = (preset: FilamentPreset) => {
	const vendor = [preset.settings.filament_vendor].flat()[0]

	return typeof vendor === "string" && vendor.trim() !== "" ? vendor.trim() : "Other"
}

const shown = (line: TextLine) => line.text.trim().replace(/\s+/gu, " ")

const lineMatching = (lines: ReadonlyArray<TextLine>, pattern: RegExp) =>
	Option.fromNullishOr(lines.find((line) => pattern.test(shown(line).toLowerCase())))

// The pencil sits under the material's name, this many points below the top edge of the slot's 52 by 80 point button, as measured on the real Device tab on 2026-12-04. An empty slot draws no pencil.
export const pencilBelowTop = 58

// The pencil's centre in cua-driver's click space. Screenshots are at the display's pixel scale, so points are turned into pixels by the window's width in points.
export const pencilPoint = (slot: Frame, screenshot: Screenshot, windowWidth: number) => {
	if (slot.height <= pencilBelowTop) return Option.none()

	const pixelsPerPoint = windowWidth > 0 ? screenshot.width / windowWidth : 1

	return Option.some(
		toClickSpace({
			x: (slot.x + slot.width / 2) * pixelsPerPoint,
			y: (slot.y + pencilBelowTop) * pixelsPerPoint,
		}),
	)
}

const asciiWords = (text: string) =>
	Array.from(text.toLowerCase().matchAll(/[a-z0-9+]+/gu), (match) => match[0])

// The rows that may show the alias, top to bottom. Vision reads Japanese in Studio's small text badly but keeps its Latin words, so a row counts when it carries every Latin word of the alias. Two aliases that differ only in Japanese both count, and the driver tells them apart by Studio's own field afterwards.
export const rowCandidates = (lines: ReadonlyArray<TextLine>, alias: string) => {
	const exact = lines.filter((line) => shown(line) === alias)

	if (exact.length > 0) return exact

	const wanted = asciiWords(alias)

	return lines
		.filter((line) => {
			const words = asciiWords(shown(line))

			return wanted.length > 0 && wanted.every((word) => words.includes(word))
		})
		.toSorted((a, b) => a.y - b.y)
}

const waitForWindow = (pid: number, title: string) =>
	DriverTiming.use((timing) => waitFor(findWindow(pid, title), timing.dialogWait))

const settle = DriverTiming.use((timing) => Effect.sleep(timing.settle))

const pressText = (pid: number, window: StudioWindow, pattern: RegExp) =>
	Effect.gen(function* () {
		const { lines } = yield* readWindow(window)
		const line = lineMatching(lines, pattern)

		if (Option.isNone(line)) return false

		yield* clickLine(pid, window, line.value)
		yield* settle

		return true
	})

// Studio's Label is a native static text, so the tree carries the filament field's alias exactly where Vision misreads Japanese. The tree writes a static text's words as its value.
export const staticTexts = (tree: string) =>
	Array.from(tree.matchAll(/AXStaticText = "([^"]*)"/gu), (match) => match[1] ?? "")

const fieldTexts = (pid: number, window: StudioWindow) =>
	CuaDriver.use((driver) => driver.windowTree(pid, window.window_id)).pipe(Effect.map(staticTexts))

// The value drawn to the right of a field's label on the same row.
export const rightOf = (lines: ReadonlyArray<TextLine>, label: TextLine) =>
	Option.fromNullishOr(
		lines
			.filter(
				(line) =>
					line !== label &&
					line.x > label.x + label.width &&
					Math.abs(line.y + line.height / 2 - (label.y + label.height / 2)) < label.height,
			)
			.toSorted((a, b) => a.x - b.x)[0],
	)

// The Filament field's value: the line to the right of a "Filament" label, or the value part of one line when OCR joins the label and the value, as it read "Filament Generic PLA" on Linux on 2026-12-11. The joined line's value part is placed by its share of the characters.
export const filamentField = (lines: ReadonlyArray<TextLine>) => {
	const beside = lineMatching(lines, /^filament$/u).pipe(
		Option.flatMap((label) => rightOf(lines, label)),
	)

	if (Option.isSome(beside)) return beside

	return Option.fromNullishOr(
		lines
			.map((line) => ({ line, joined: /^(filament\s+)(\S.*)$/iu.exec(line.text.trim()) }))
			.find(({ joined }) => joined !== null),
	).pipe(
		Option.map(({ line, joined }): TextLine => {
			const whole = line.text.trim()
			const start = (joined?.[1] ?? "").length / whole.length

			return {
				text: joined?.[2] ?? "",
				x: line.x + line.width * start,
				y: line.y,
				width: line.width * (1 - start),
				height: line.height,
			}
		}),
	)
}

// Opens Select Filament from the Filament field, on the brand's list of presets. It opens on Filament Manager, whose search covers spools only, so the driver moves to System presets and the brand.
const openBrand = (pid: number, setting: StudioWindow, vendor: string) =>
	Effect.gen(function* () {
		const { lines } = yield* readWindow(setting)
		const field = filamentField(lines)

		if (Option.isNone(field))
			return yield* controlMissing(`Studio's ${settingTitle} shows no Filament field`, {
				dialog: dialogText(lines),
			})

		yield* clickLine(pid, setting, field.value)

		const picker = yield* waitForWindow(pid, selectTitle)

		if (Option.isNone(picker))
			return yield* controlMissing(`Studio's Filament field did not open ${selectTitle}`)

		if (!(yield* pressText(pid, picker.value, /^system presets$/u)))
			return yield* controlMissing(`Studio's ${selectTitle} shows no System presets tab`)

		const vendorPattern = new RegExp(
			`^${vendor.toLowerCase().replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}$`,
			"u",
		)

		if (!(yield* pressText(pid, picker.value, vendorPattern)))
			return yield* controlMissing(`Studio's ${selectTitle} lists no brand ${vendor}`)

		return picker.value
	})

const closeWindow = (pid: number, window: StudioWindow) =>
	pressText(pid, window, /^close$/u).pipe(Effect.ignore)

// Picks the preset in Select Filament and checks Studio's Filament field shows it. Nothing reaches the printer until Materials Setting's Confirm, so a row that turns out to be another preset is simply replaced by the next one.
const chooseFilament = (pid: number, setting: StudioWindow, alias: string, vendor: string) =>
	Effect.gen(function* () {
		const tried: Array<string> = []

		for (let attempt = 0; ; attempt++) {
			const picker = yield* openBrand(pid, setting, vendor)
			const { lines } = yield* readWindow(picker)
			const row = rowCandidates(lines, alias)[attempt]

			if (row === undefined) {
				yield* closeWindow(pid, picker)

				return yield* controlMissing(
					`Studio's ${selectTitle} lists no ${vendor} filament named ${alias}`,
					{ dialog: dialogText(lines), tried: tried.join(", ") || "none" },
				)
			}

			yield* clickLine(pid, picker, row)
			yield* settle

			if (!(yield* pressText(pid, picker, /^confirm$/u)))
				return yield* controlMissing(`Studio's ${selectTitle} shows no Confirm button`)

			yield* waitGone(pid, picker)

			const field = yield* fieldTexts(pid, setting)

			if (field.includes(alias)) return

			tried.push(field.find((text) => text !== settingTitle) ?? row.text)
		}
	})

// Studio hides Confirm while the printer prints, unless the printer supports changing slots then, and says so in a tip.
const refusalTip = /not supported/u

// Studio has no accessibility element for the pencil, so the click is placed from the frame System Events gives the slot's button.
const clickPencil = (pid: number, main: StudioWindow, slot: string, button: string) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const frames = yield* AppControls.use((controls) =>
			controls.buttonFrames(pid, main.title, button),
		)
		const screenshot = yield* driver.screenshot(main.window_id)
		const pencil = Option.fromNullishOr(frames.at(-1)).pipe(
			Option.flatMap((frame) => pencilPoint(frame, screenshot, main.bounds.width)),
		)

		if (Option.isNone(pencil))
			return yield* controlMissing(`Studio's Device tab shows no pencil on ${slot}`, {
				button,
				frames: frames.map((frame) => JSON.stringify(frame)).join(" ") || "none",
			})

		yield* driver.clickAt(pid, main.window_id, pencil.value.x, pencil.value.y)
	})

// Sets a slot's filament on the Device tab: pressing the slot's button opened Materials Setting on the real Device tab, and the slot's pencil opens it otherwise, its Filament field opens Select Filament, and Confirm sends the setting to the printer. Done means Studio closed Materials Setting. Only the printer's next report proves the slot changed, and spooled waits for it.
export const setSlot = (command: SlotSet) =>
	Effect.gen(function* () {
		const { pid, main, windows } = yield* studioWindows

		yield* refuseOpenDialogs(pid, windows, main)

		const preset = (yield* PresetFiles.use((files) => files.userPresets)).find(
			(held) => held.name === command.preset,
		)

		if (preset === undefined)
			return yield* badRequest(
				`Studio holds no user preset named ${command.preset}`,
				"Import spooled's presets into Studio first",
			)

		const page = yield* openDevicePage
		yield* keepCameraStopped(page)

		const slot = yield* findSlot(pid, page.window, command.slot)

		if (Option.isNone(slot))
			return yield* controlMissing(`Studio's Device tab shows no slot named ${command.slot}`)

		// An empty slot has no spool to describe, so the driver refuses before it selects the slot.
		if (Option.exists(slot.value.material, isEmptySlot))
			return yield* printerRefused(
				`Studio shows ${command.slot} empty, so its filament cannot be set`,
				`Put a spool in ${command.slot} first, then set its filament again`,
			)

		const opened = yield* pressSlot(pid, slot.value)

		// On the Mac the pencil is placed from the slot button's frame. On Linux, clicking the box only selects the slot, so the driver clicks the pencil it read under the material.
		if (Option.isNone(opened)) {
			if (Option.isSome(slot.value.button))
				yield* clickPencil(pid, main, command.slot, slot.value.button.value)
			else if (Option.isSome(slot.value.pencil)) {
				const pencil = slot.value.pencil.value

				yield* CuaDriver.use((driver) =>
					driver.clickAt(pid, page.window.window_id, pencil.x, pencil.y),
				)
			}
		}

		const setting = yield* waitForWindow(pid, settingTitle)

		if (Option.isNone(setting))
			return yield* controlMissing(
				`Neither ${command.slot}'s button nor its pencil on the Device tab opened ${settingTitle}`,
			)

		const alias = aliasOf(command.preset)

		yield* Effect.gen(function* () {
			const { lines: opened } = yield* readWindow(setting.value)

			if (refusalTip.test(dialogText(opened).toLowerCase()))
				return yield* printerRefused(
					`Studio does not let ${command.slot} change now`,
					"Wait until the print has finished, then set the slot again",
					{ dialog: dialogText(opened) },
				)

			if (!(yield* fieldTexts(pid, setting.value)).includes(alias))
				yield* chooseFilament(pid, setting.value, alias, vendorOf(preset))

			if (!(yield* pressText(pid, setting.value, /^confirm$/u)))
				return yield* controlMissing(`Studio's ${settingTitle} shows no Confirm button`)

			const library = yield* findWindow(pid, libraryTitle)

			// Save Only sets the slot without adding the preset to the owner's filament library.
			if (Option.isSome(library)) yield* pressText(pid, library.value, /^save only$/u)

			const gone = yield* waitGone(pid, setting.value)

			if (Option.isNone(gone)) {
				const { lines: left } = yield* readWindow(setting.value)

				return yield* dialogOpen(
					`Studio kept ${settingTitle} open after Confirm`,
					dialogText(left),
					`Read the message in Studio's ${settingTitle}, then close it`,
				)
			}
		}).pipe(
			Effect.tapError(() =>
				Effect.gen(function* () {
					for (const title of [selectTitle, settingTitle]) {
						const still = yield* findWindow(pid, title)

						if (Option.isSome(still)) yield* closeWindow(pid, still.value)
					}
				}).pipe(Effect.ignore),
			),
		)
	})
