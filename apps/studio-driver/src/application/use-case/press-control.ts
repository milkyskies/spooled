import { Effect, Option } from "effect"
import { findButton } from "../../domain/models/ax-element"
import type { ButtonCommand, ButtonKind } from "../../domain/models/command"
import { findInfoDialog, findSendDialog } from "../../domain/models/studio-window"
import { CuaDriver } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { answerDialog, DialogAnswer, dialogText } from "../../domain/services/screen-text"
import { type DevicePage, readElements } from "./open-device-page"
import { clickLine, fail, listWindows, readWindow as readDialog, waitFor } from "./studio-steps"

const openDialog = (pid: number) => listWindows(pid).pipe(Effect.map(findInfoDialog))

// Studio may answer a press with a "Bambu Studio info" window whose buttons are drawn, not exposed to accessibility. The driver reads the window and presses the button that carries out the command.
const answerConfirmation = (pid: number, kind: ButtonKind) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const dialog = yield* waitFor(openDialog(pid), timing.dialogWait)

		if (Option.isNone(dialog)) return

		const { screenshot, lines } = yield* readDialog(dialog.value)
		const answer = answerDialog(lines, kind)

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

const labelFor = (kind: ButtonKind) => {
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
	}
}

// Presses the button for one command on the open Device page and answers any confirmation. Succeeding means the click went through, not that the printer obeyed.
export const pressControl = (command: ButtonCommand, page: DevicePage) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver

		if (Option.isSome(findSendDialog(yield* listWindows(page.pid))))
			return yield* fail(
				"Studio shows the Send print job dialog, which blocks its other windows. Send or cancel the prepared print first",
			)

		const existing = yield* openDialog(page.pid)

		if (Option.isSome(existing)) {
			const { lines } = yield* readDialog(existing.value)

			return yield* fail(`Studio already shows a dialog: ${dialogText(lines)}`)
		}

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

		yield* answerConfirmation(page.pid, command.kind)
	})
