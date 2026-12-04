import { Effect, Option } from "effect"
import { type AxElement, findButton } from "../../domain/models/ax-element"
import type {
	FanName,
	FanSet,
	HeaterName,
	LightSet,
	SpeedLevel,
	SpeedSet,
	TemperatureSet,
} from "../../domain/models/command"
import {
	badRequest,
	controlMissing,
	notConfirmed,
	printerRefused,
} from "../../domain/models/failure"
import type { StudioWindow } from "../../domain/models/studio-window"
import { CuaDriver } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { clickPoint, dialogText, type TextLine } from "../../domain/services/screen-text"
import { type DevicePage, readElements } from "./open-device-page"
import { refuseOpenDialogs } from "./press-control"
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

const requireButton = (elements: ReadonlyArray<AxElement>, label: string) =>
	Option.match(findButton(elements, label), {
		onNone: () => controlMissing(`Studio's Device page shows no ${label} button`),
		onSome: Effect.succeed,
	})

// Lamp toggles the chamber light. Turning it off during a task makes Studio warn that AI monitoring such as spaghetti detection stops without light, with Keep it On and Still turn it Off drawn as its buttons. Turning it on asks nothing.
export const setLight = (command: LightSet, page: DevicePage) =>
	Effect.gen(function* () {
		yield* refuseOpenDialogs(page.pid)

		const elements = yield* readElements(page.pid, page.window.window_id)
		const lamp = yield* requireButton(elements, "Lamp")
		const before = yield* onScreenIds(page.pid)

		yield* pressButton(page, lamp, "Lamp")

		const dialog = yield* waitForNewWindow(page.pid, before)

		if (Option.isNone(dialog)) return

		const { lines } = yield* readWindow(dialog.value)
		const keep = findLine(lines, /^keep it on$/u)
		const turnOff = findLine(lines, /^still turn it off$/u)

		if (command.on && Option.isSome(keep)) {
			yield* clickLine(page.pid, dialog.value, keep.value)

			return yield* badRequest(
				"Studio asked whether to turn the light off, so the light was already on",
				"Read the printer's light state before choosing the command",
			)
		}

		if (command.on || Option.isNone(turnOff))
			return yield* refuseDialog(page.pid, dialog.value, lines)

		yield* clickLine(page.pid, dialog.value, turnOff.value)

		if (!(yield* waitUntilClosed(page.pid, dialog.value)))
			return yield* notConfirmed("Studio's light warning stayed open after the driver answered it")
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

const fieldOf = (pid: number, windowId: number, heater: HeaterName) =>
	readElements(pid, windowId).pipe(
		Effect.flatMap((elements) =>
			Option.match(Option.fromNullishOr(findTemperatureFields(elements).get(heater)), {
				onNone: () =>
					controlMissing(`Studio's Device page shows no field for the ${heaterWords[heater]}`),
				onSome: Effect.succeed,
			}),
		),
	)

// Studio's page refuses a target above the printer's limit with a line of text under the field, not a dialog.
const limitWarning = /temperature (cannot exceed|should not be less)/u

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
		const windowId = page.window.window_id

		yield* refuseOpenDialogs(page.pid)

		const field = yield* fieldOf(page.pid, windowId, command.heater)
		const index = yield* pressable(field, `${heaterWords[command.heater]} temperature`)
		const earlier = Option.getOrElse(field.value, () => "0")
		const wanted = String(command.targetC)

		yield* driver.pressElement(page.pid, windowId, index)
		yield* replaceText(page.pid, wanted)

		const typed = yield* fieldOf(page.pid, windowId, command.heater)

		if (!Option.contains(typed.value, wanted)) {
			yield* replaceText(page.pid, earlier)
			yield* driver.pressKey(page.pid, "return")

			return yield* notConfirmed(
				`Studio's ${heaterWords[command.heater]} field showed ${Option.getOrElse(typed.value, () => "nothing")} instead of ${wanted}, so nothing was sent`,
				{ field: Option.getOrElse(typed.value, () => "") },
			)
		}

		const before = yield* onScreenIds(page.pid)

		yield* driver.pressKey(page.pid, "return")

		const dialog = yield* waitForNewWindow(page.pid, before)

		if (Option.isSome(dialog)) {
			const { lines } = yield* readWindow(dialog.value)

			return yield* refuseDialog(page.pid, dialog.value, lines)
		}

		const warning = (yield* readElements(page.pid, windowId)).find((element) =>
			Option.exists(element.value, (text) => limitWarning.test(text.toLowerCase())),
		)

		if (warning !== undefined)
			return yield* printerRefused(
				`Studio answered: ${Option.getOrElse(warning.value, () => "")}`,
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

const percentLabel = /^(\d{1,3})%$/u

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

// Studio's speed popup is one drawn bar. A click on the bar beside the thumb moves one level that way and sends that level at once; the thumb sits on the current level, so the driver clicks halfway between the current level's name and the next one's.
export const setSpeed = (command: SpeedSet, page: DevicePage) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const timing = yield* DriverTiming

		yield* refuseOpenDialogs(page.pid)

		const elements = yield* readElements(page.pid, page.window.window_id)
		const button = yield* Option.match(findSpeedButton(elements), {
			onNone: () => controlMissing("Studio's Device page shows no speed button"),
			onSome: Effect.succeed,
		})
		const label = Option.getOrElse(
			Option.orElse(button.title, () => button.help),
			() => "",
		)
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

		yield* pressButton(page, button, "speed")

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

// The names Studio's fan popup gives each fan of the X2D, from its printer file N6.json. The auxiliary fans are renamed in heating mode and when the right one filters.
const fanCards: Readonly<Record<FanName, RegExp>> = {
	part: /^parts?$/u,
	"left-aux": /^left ?\((aux|heating)\)$/u,
	"right-aux": /^right ?\((aux|filter)\)$/u,
	exhaust: /^exhaust$/u,
}

const fanWords: Readonly<Record<FanName, string>> = {
	part: "part cooling",
	"left-aux": "left auxiliary",
	"right-aux": "right auxiliary",
	exhaust: "exhaust",
}

// Studio draws each fan's speed as "NN%" between a minus at the left end and a plus at the right end of a 154 point wide control.
const fanButtonOffsetPoints = 65

const fanPercent = /^(\d{1,3}) ?%$/u

// The fan's speed is the nearest percent drawn below its name.
const speedBelow = (lines: ReadonlyArray<TextLine>, name: TextLine) =>
	Option.fromNullishOr(
		lines
			.filter((line) => fanPercent.test(line.text.trim()) && line.y > name.y)
			.toSorted(
				(a, b) => Math.hypot(a.x - name.x, a.y - name.y) - Math.hypot(b.x - name.x, b.y - name.y),
			)[0],
	)

const readFan = (popup: StudioWindow, fan: FanName) =>
	Effect.gen(function* () {
		const { screenshot, lines } = yield* readWindow(popup)
		const name = findLine(lines, fanCards[fan])
		const speed = Option.flatMap(name, (found) => speedBelow(lines, found))
		const scale = popup.bounds.width > 0 ? screenshot.width / popup.bounds.width : 1

		return Option.map(speed, (line) => ({
			line,
			percent: Number(fanPercent.exec(line.text.trim())?.[1]),
			scale,
			lines,
		}))
	})

// The first fan change during a print asks to confirm with Change Anyway. Studio then stops asking until it restarts.
const answerFanWarning = (pid: number, before: ReadonlySet<number>) =>
	Effect.gen(function* () {
		const warning = yield* waitForNewWindow(pid, before)

		if (Option.isNone(warning)) return

		const { lines } = yield* readWindow(warning.value)
		const change = findLine(lines, /^change anyway$/u)

		if (Option.isNone(change)) return yield* refuseDialog(pid, warning.value, lines)

		yield* clickLine(pid, warning.value, change.value)
	})

// Each click on the plus or the minus moves the fan by ten percent and sends that speed at once.
export const setFan = (command: FanSet, page: DevicePage) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const timing = yield* DriverTiming

		yield* refuseOpenDialogs(page.pid)

		const elements = yield* readElements(page.pid, page.window.window_id)
		const button = yield* Option.match(
			Option.orElse(findButton(elements, "Fan"), () => findButton(elements, "Air Management")),
			{
				onNone: () => controlMissing("Studio's Device page shows no Fan button"),
				onSome: Effect.succeed,
			},
		)
		const before = yield* onScreenIds(page.pid)

		yield* pressButton(page, button, "Fan")

		const popup = yield* waitForNewWindow(page.pid, before)

		if (Option.isNone(popup))
			return yield* controlMissing("Studio did not open its fan control after the Fan button")

		const withPopup = new Set([...before, popup.value.window_id])
		const shown = yield* readFan(popup.value, command.fan)

		if (Option.isNone(shown)) {
			yield* closePopup(page.pid, popup.value)

			return yield* printerRefused(
				`Studio's fan control shows no ${fanWords[command.fan]} fan`,
				"Look at Studio's fan control for the fans the printer offers in its current mode",
			)
		}

		const { line, percent, scale } = shown.value
		const centre = clickPoint(line)
		const offset = fanButtonOffsetPoints * scale
		const clicks = Math.abs(command.percent - percent) / 10
		const x = Math.round(command.percent > percent ? centre.x + offset : centre.x - offset)

		for (let click = 0; click < clicks; click++) {
			yield* driver.clickAt(page.pid, popup.value.window_id, x, centre.y)

			if (click === 0) yield* answerFanWarning(page.pid, withPopup)
			else yield* Effect.sleep(timing.pollEvery)
		}

		const after = yield* readFan(popup.value, command.fan)

		yield* closePopup(page.pid, popup.value)

		if (!Option.exists(after, (read) => read.percent === command.percent))
			return yield* notConfirmed(
				`Studio's fan control shows the ${fanWords[command.fan]} fan at ${Option.match(after, { onNone: () => "an unreadable speed", onSome: (read) => `${read.percent}%` })}, not ${command.percent}%`,
			)
	})
