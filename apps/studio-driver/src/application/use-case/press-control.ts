import { Data, Duration, Effect, Option } from "effect"
import { findButton } from "../../domain/models/ax-element"
import type { Command, CommandKind } from "../../domain/models/command"
import { findInfoDialog, type StudioWindow } from "../../domain/models/studio-window"
import { CuaDriver, TextReader } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { lampIconRegion, regionIsLit } from "../../domain/services/lamp-light"
import {
	answerDialog,
	clickPoint,
	DialogAnswer,
	dialogText,
	findLampLabel,
} from "../../domain/services/screen-text"
import { type DevicePage, readElements } from "./open-device-page"

export class CommandFailed extends Data.TaggedError("CommandFailed")<{ readonly reason: string }> {}

const fail = (reason: string) => Effect.fail(new CommandFailed({ reason }))

// Polls until found returns a value or the wait runs out.
const waitFor = <A, E, R>(found: Effect.Effect<Option.Option<A>, E, R>, wait: Duration.Duration) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const attempts = Math.max(
			1,
			Math.ceil(Duration.toMillis(wait) / Math.max(1, Duration.toMillis(timing.pollEvery))),
		)

		for (let attempt = 0; attempt < attempts; attempt++) {
			const value = yield* found

			if (Option.isSome(value)) return value

			yield* Effect.sleep(timing.pollEvery)
		}

		return yield* found
	})

const openDialog = (pid: number) =>
	CuaDriver.use((driver) => driver.listWindows(pid)).pipe(Effect.map(findInfoDialog))

const readDialog = (dialog: StudioWindow) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const reader = yield* TextReader
		const screenshot = yield* driver.screenshot(dialog.window_id)

		return { screenshot, lines: yield* reader.read(screenshot.png) }
	})

const clickLine = (
	pid: number,
	dialog: StudioWindow,
	line: Parameters<typeof clickPoint>[0],
	image: Parameters<typeof clickPoint>[1],
) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const point = clickPoint(line, image, yield* driver.maxImageDimension)

		yield* driver.clickAt(pid, dialog.window_id, point.x, point.y)
	})

// Studio may answer a press with a "Bambu Studio info" window whose buttons are drawn, not exposed to accessibility. The driver reads the window and presses the button that carries out the command.
const answerConfirmation = (pid: number, kind: CommandKind, on: Option.Option<boolean>) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const dialog = yield* waitFor(openDialog(pid), timing.dialogWait)

		if (Option.isNone(dialog)) return

		const { screenshot, lines } = yield* readDialog(dialog.value)
		const answer = answerDialog(lines, kind, on)

		yield* DialogAnswer.$match(answer, {
			Confirm: ({ button }) => clickLine(pid, dialog.value, button, screenshot),
			Refuse: ({ text, dismiss }) =>
				Effect.gen(function* () {
					if (Option.isSome(dismiss)) yield* clickLine(pid, dialog.value, dismiss.value, screenshot)

					return yield* fail(`Studio answered: ${text}`)
				}),
		})

		const closed = yield* waitFor(
			openDialog(pid).pipe(
				Effect.map((still) => (Option.isNone(still) ? Option.some(true) : Option.none())),
			),
			timing.dialogWait,
		)

		if (Option.isNone(closed))
			return yield* fail("Studio's confirmation stayed open after the driver answered it")
	})

const lampIsOn = (page: DevicePage) =>
	Effect.gen(function* () {
		if (!page.window.is_on_screen) return Option.none<boolean>()

		const driver = yield* CuaDriver
		const reader = yield* TextReader
		const screenshot = yield* driver.screenshot(page.window.window_id)
		const label = findLampLabel(yield* reader.read(screenshot.png))

		return Option.map(label, (line) => regionIsLit(screenshot.png, lampIconRegion(line)))
	})

const labelFor = (kind: CommandKind) => {
	switch (kind) {
		case "pause":
			return {
				press: "Pause",
				otherwise: Option.some({ label: "Resume", reason: "the print is already paused" }),
			}
		case "resume":
			return {
				press: "Resume",
				otherwise: Option.some({ label: "Pause", reason: "the print is not paused" }),
			}
		case "stop":
			return { press: "Stop", otherwise: Option.none() }
		case "light":
			return { press: "Lamp", otherwise: Option.none() }
	}
}

// Wanted light state, or none when the command asks for a toggle and the lamp cannot be seen.
const wantedLight = (command: Command, page: DevicePage) =>
	Effect.gen(function* () {
		const current = yield* lampIsOn(page)

		return {
			current,
			wanted: Option.orElse(command.on, () => Option.map(current, (lit) => !lit)),
		}
	})

// Presses the button for one command on the open Device page and answers any confirmation. Succeeding means the click went through, not that the printer obeyed.
export const pressControl = (command: Command, page: DevicePage) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const existing = yield* openDialog(page.pid)

		if (Option.isSome(existing)) {
			const { lines } = yield* readDialog(existing.value)

			return yield* fail(`Studio already shows a dialog: ${dialogText(lines)}`)
		}

		const light =
			command.kind === "light" ? Option.some(yield* wantedLight(command, page)) : Option.none()
		const wanted = Option.flatMap(light, ({ wanted }) => wanted)
		const alreadyThere = Option.exists(light, ({ current, wanted }) =>
			Option.isSome(current) && Option.isSome(wanted) ? current.value === wanted.value : false,
		)

		if (alreadyThere) return

		const { press, otherwise } = labelFor(command.kind)
		const elements = yield* readElements(page.pid, page.window.window_id)
		const button = findButton(elements, press)

		if (Option.isNone(button)) {
			const shown = Option.filter(otherwise, ({ label }) =>
				Option.isSome(findButton(elements, label)),
			)

			return yield* fail(
				Option.match(shown, {
					onSome: ({ label, reason }) => `Studio shows ${label}, so ${reason}`,
					onNone: () => `Studio's Device page shows no ${press} button`,
				}),
			)
		}

		if (button.value.disabled) return yield* fail(`Studio shows the ${press} button greyed out`)

		yield* Option.match(button.value.index, {
			onSome: (index) => driver.pressElement(page.pid, page.window.window_id, index),
			onNone: () => fail(`Studio's ${press} button cannot be pressed`),
		})

		yield* answerConfirmation(page.pid, command.kind, wanted)
	})
