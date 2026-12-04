import { Effect, Option } from "effect"
import type { AxElement } from "../../domain/models/ax-element"
import type { HeaterName, SpeedLevel, SpeedSet, TemperatureSet } from "../../domain/models/command"
import {
	badRequest,
	controlMissing,
	notConfirmed,
	printerRefused,
} from "../../domain/models/failure"
import type { StudioWindow } from "../../domain/models/studio-window"
import { CuaDriver } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import {
	clickPoint,
	dialogText,
	findSpeedLine,
	type HeaterRow,
	readHeaterRows,
	type TextLine,
} from "../../domain/services/screen-text"
import { type DevicePage, readDevicePage, readElements } from "./open-device-page"
import { refuseOpenDialog } from "./press-control"
import { clickLine, listWindows, readWindow, waitFor } from "./studio-steps"

const normalise = (text: string) => text.trim().replace(/\s+/gu, " ").toLowerCase()

const onScreenIds = (pid: number) =>
	listWindows(pid).pipe(
		Effect.map(
			(windows) =>
				new Set(windows.filter((window) => window.is_on_screen).map((window) => window.window_id)),
		),
	)

// The window a press opened: one on screen now that was not before it.
const newWindow = (pid: number, before: ReadonlySet<number>) =>
	listWindows(pid).pipe(
		Effect.map((windows) =>
			Option.fromNullishOr(
				windows.find((window) => window.is_on_screen && !before.has(window.window_id)),
			),
		),
	)

const waitForNewWindow = (pid: number, before: ReadonlySet<number>) =>
	DriverTiming.use((timing) => waitFor(newWindow(pid, before), timing.dialogWait))

const waitUntilClosed = (pid: number, window: StudioWindow) =>
	DriverTiming.use((timing) =>
		waitFor(
			listWindows(pid).pipe(
				Effect.map((windows) =>
					windows.some((open) => open.is_on_screen && open.window_id === window.window_id)
						? Option.none()
						: Option.some(true),
				),
			),
			timing.dialogWait,
		),
	).pipe(Effect.map(Option.isSome))

const findLine = (lines: ReadonlyArray<TextLine>, pattern: RegExp) =>
	Option.fromNullishOr(lines.find((line) => pattern.test(normalise(line.text))))

const dismissal = /^(cancel|close|no|keep it on|ok)$/u

// Closes a dialog the driver does not want with its way out, and fails with the dialog's words.
const refuseDialog = (pid: number, dialog: StudioWindow, lines: ReadonlyArray<TextLine>) =>
	Effect.gen(function* () {
		const text = dialogText(lines)
		const way = findLine(lines, /^cancel$/u).pipe(Option.orElse(() => findLine(lines, dismissal)))

		if (Option.isSome(way)) yield* clickLine(pid, dialog, way.value)

		return yield* printerRefused(
			`Studio answered: ${text}`,
			"Read Studio's answer and change what it asks for, then send the command again",
			{ dialog: text },
		)
	})

// Popups dismiss on Escape. One that stays open closes by itself when Studio loses the focus, so it does not fail a command that already went through.
const closePopup = (pid: number, popup: StudioWindow) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver

		yield* driver.pressKey(pid, "escape")

		if (!(yield* waitUntilClosed(pid, popup)))
			yield* Effect.logWarning("Studio's popup stayed open after Escape")
	})

const pressable = (button: AxElement, label: string) =>
	Option.match(button.index, {
		onNone: () => controlMissing(`Studio's ${label} button cannot be pressed`),
		onSome: (index) =>
			button.disabled
				? printerRefused(
						`Studio shows the ${label} button greyed out`,
						"Look at Studio's Device tab for why the printer does not take the command",
					)
				: Effect.succeed(index),
	})

const pressButton = (page: DevicePage, button: AxElement, label: string) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const index = yield* pressable(button, label)

		yield* driver.pressElement(page.pid, page.window.window_id, index)
	})

const isTemperatureField = (element: AxElement) =>
	element.role === "AXTextField" &&
	Option.exists(element.title, (title) => title === "Set Temperature")

// The nozzle fields follow a static "L" or "R". The bed and chamber fields carry no label and come after them, bed first.
export const findTemperatureFields = (elements: ReadonlyArray<AxElement>) => {
	const found = new Map<HeaterName, AxElement>()
	const unlabelled: Array<AxElement> = []
	let side: Option.Option<HeaterName> = Option.none()

	for (const element of elements) {
		const text = element.role === "AXStaticText" ? Option.getOrUndefined(element.value) : undefined

		if (text === "L") side = Option.some("left-nozzle")
		else if (text === "R") side = Option.some("right-nozzle")
		else if (isTemperatureField(element)) {
			if (Option.isSome(side)) found.set(side.value, element)
			else unlabelled.push(element)

			side = Option.none()
		}
	}

	const [bed, chamber] = unlabelled

	if (bed !== undefined) found.set("bed", bed)

	if (chamber !== undefined) found.set("chamber", chamber)

	return found
}

const heaterWords: Readonly<Record<HeaterName, string>> = {
	"left-nozzle": "left nozzle",
	"right-nozzle": "right nozzle",
	bed: "bed",
	chamber: "chamber",
}

const heaterOrder: ReadonlyArray<HeaterName> = ["left-nozzle", "right-nozzle", "bed", "chamber"]

// The screenshot names no heater, so the rows are told apart by their order, which holds only when all four are read.
export const findHeaterRows = (
	lines: ReadonlyArray<TextLine>,
): ReadonlyMap<HeaterName, HeaterRow> => {
	const rows = readHeaterRows(lines)

	if (rows.length !== heaterOrder.length) return new Map()

	return new Map(
		heaterOrder.flatMap((heater, place) =>
			Option.toArray(Option.fromNullishOr(rows[place])).map((row) => [heater, row] as const),
		),
	)
}

const noHeater = (heater: HeaterName) =>
	controlMissing(`Studio's Device page shows no field for the ${heaterWords[heater]}`)

const axFieldOf = (pid: number, windowId: number, heater: HeaterName) =>
	readElements(pid, windowId).pipe(
		Effect.map((elements) => Option.fromNullishOr(findTemperatureFields(elements).get(heater))),
	)

const drawnRowOf = (page: DevicePage, heater: HeaterName) =>
	readDevicePage(page.window).pipe(
		Effect.map(({ lines }) => Option.fromNullishOr(findHeaterRows(lines).get(heater))),
	)

// A heater's field as the driver reaches it: through accessibility when Studio's tree lists it, and otherwise by its place in the screenshot.
const heaterField = (page: DevicePage, heater: HeaterName) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const windowId = page.window.window_id
		const element = yield* axFieldOf(page.pid, windowId, heater)

		if (Option.isSome(element)) {
			const index = yield* pressable(element.value, `${heaterWords[heater]} temperature`)

			return {
				earlier: Option.getOrElse(element.value.value, () => "0"),
				press: driver.pressElement(page.pid, windowId, index),
				typed: axFieldOf(page.pid, windowId, heater).pipe(
					Effect.map(Option.flatMap((field) => field.value)),
				),
				drawn: false,
			}
		}

		const row = yield* drawnRowOf(page, heater)

		if (Option.isNone(row)) return yield* noHeater(heater)

		return {
			earlier: String(row.value.target),
			press: driver.clickAt(page.pid, windowId, row.value.targetAt.x, row.value.targetAt.y),
			typed: drawnRowOf(page, heater).pipe(Effect.map(Option.map((typed) => String(typed.target)))),
			drawn: true,
		}
	})

// Studio's page refuses a target above the printer's limit with a line of text under the field, not a dialog.
const limitWarning = /temperature (cannot exceed|should not be less)/u

const findLimitWarning = (page: DevicePage, drawn: boolean) =>
	Effect.gen(function* () {
		const element = (yield* readElements(page.pid, page.window.window_id)).find((element) =>
			Option.exists(element.value, (text) => limitWarning.test(text.toLowerCase())),
		)

		if (element !== undefined) return element.value

		if (!drawn) return Option.none<string>()

		const { lines } = yield* readDevicePage(page.window)

		return Option.fromNullishOr(lines.find((line) => limitWarning.test(normalise(line.text)))).pipe(
			Option.map((line) => line.text.trim()),
		)
	})

const replaceText = (pid: number, text: string) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver

		yield* driver.hotkey(pid, ["cmd", "a"])
		yield* driver.pressKey(pid, "delete")
		yield* driver.typeText(pid, text)
	})

// The field commits on Enter and also when it loses the focus, so a wrong number is never left in it: the driver checks what it typed before pressing Enter, and puts the earlier target back when it differs.
export const setTemperature = (command: TemperatureSet, page: DevicePage) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver

		yield* refuseOpenDialog(page.pid)

		const field = yield* heaterField(page, command.heater)
		const wanted = String(command.targetC)

		yield* field.press
		yield* replaceText(page.pid, wanted)

		const typed = yield* field.typed

		if (!Option.contains(typed, wanted)) {
			yield* replaceText(page.pid, field.earlier)
			yield* driver.pressKey(page.pid, "return")

			return yield* notConfirmed(
				`Studio's ${heaterWords[command.heater]} field showed ${Option.getOrElse(typed, () => "nothing")} instead of ${wanted}, so nothing was sent`,
				{ field: Option.getOrElse(typed, () => "") },
			)
		}

		const before = yield* onScreenIds(page.pid)

		yield* driver.pressKey(page.pid, "return")

		const dialog = yield* waitForNewWindow(page.pid, before)

		if (Option.isSome(dialog)) {
			const { lines } = yield* readWindow(dialog.value)

			return yield* refuseDialog(page.pid, dialog.value, lines)
		}

		const warning = yield* findLimitWarning(page, field.drawn)

		if (Option.isSome(warning))
			return yield* printerRefused(
				`Studio answered: ${warning.value}`,
				"Choose a temperature inside the printer's limit",
			)
	})

const speedOrder: ReadonlyArray<SpeedLevel> = ["silent", "standard", "sport", "ludicrous"]

const speedLabels: Readonly<Record<SpeedLevel, string>> = {
	silent: "Silent",
	standard: "Standard",
	sport: "Sport",
	ludicrous: "Ludicrous",
}

// The speed button shows the printer's speed in percent, which names the level. Studio draws the levels themselves, with no accessibility element.
const levelOfPercent: ReadonlyMap<number, SpeedLevel> = new Map([
	[50, "silent"],
	[100, "standard"],
	[124, "sport"],
	[166, "ludicrous"],
])

const percentLabel = /^(\d{1,3})\s?%$/u

export const findSpeedButton = (elements: ReadonlyArray<AxElement>) =>
	Option.fromNullishOr(
		elements.find(
			(element) =>
				element.role === "AXButton" &&
				Option.isSome(element.index) &&
				Option.exists(
					Option.orElse(element.title, () => element.help),
					(label) => percentLabel.test(label.trim()),
				),
		),
	)

// The speed button as the driver reaches it: through accessibility when Studio's tree lists it, and otherwise by its percent in the screenshot.
const speedControl = (page: DevicePage) =>
	Effect.gen(function* () {
		const button = findSpeedButton(yield* readElements(page.pid, page.window.window_id))

		if (Option.isSome(button))
			return {
				label: Option.getOrElse(
					Option.orElse(button.value.title, () => button.value.help),
					() => "",
				),
				press: pressButton(page, button.value, "speed"),
			}

		const line = findSpeedLine((yield* readDevicePage(page.window)).lines)

		if (Option.isNone(line))
			return yield* controlMissing("Studio's Device page shows no speed button")

		return { label: line.value.text, press: clickLine(page.pid, page.window, line.value) }
	})

// Studio's speed popup is one drawn bar. A click on the bar beside the thumb moves one level that way and sends that level at once; the thumb sits on the current level, so the driver clicks halfway between the current level's name and the next one's.
export const setSpeed = (command: SpeedSet, page: DevicePage) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const timing = yield* DriverTiming

		yield* refuseOpenDialog(page.pid)

		const control = yield* speedControl(page)
		const label = control.label
		const current = Option.fromNullishOr(
			levelOfPercent.get(Number(percentLabel.exec(label.trim())?.[1])),
		)

		if (Option.isNone(current))
			return yield* badRequest(
				`Studio's speed button shows ${label}, which names none of the four speed levels`,
				"Set the speed on the printer's screen",
			)

		const from = speedOrder.indexOf(current.value)
		const to = speedOrder.indexOf(command.level)

		if (from === to) return

		const before = yield* onScreenIds(page.pid)

		yield* control.press

		const popup = yield* waitForNewWindow(page.pid, before)

		if (Option.isNone(popup))
			return yield* controlMissing("Studio did not open its speed levels after the speed button")

		const { screenshot, lines } = yield* readWindow(popup.value)
		const names = speedOrder.map((level) =>
			findLine(lines, new RegExp(`^${speedLabels[level].toLowerCase()}$`, "u")),
		)
		const found = names.flatMap((name) => Option.toArray(name))

		if (found.length !== speedOrder.length) {
			yield* closePopup(page.pid, popup.value)

			return yield* controlMissing("Studio's speed popup does not show the four level names", {
				popup: dialogText(lines),
			})
		}

		const step = to > from ? 1 : -1

		for (let level = from; level !== to; level += step) {
			const here = found[level]
			const next = found[level + step]

			if (here === undefined || next === undefined) break

			const x = (clickPoint(here).x + clickPoint(next).x) / 2

			yield* driver.clickAt(
				page.pid,
				popup.value.window_id,
				Math.round(x),
				Math.round(screenshot.height / 2),
			)
			yield* Effect.sleep(timing.pollEvery)
		}

		yield* closePopup(page.pid, popup.value)
	})
