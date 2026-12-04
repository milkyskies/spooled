import { Effect, Option } from "effect"
import { findButton } from "../../domain/models/ax-element"
import type { ButtonCommand, ButtonKind, DeviceVerb } from "../../domain/models/command"
import {
	badRequest,
	controlMissing,
	dialogOpen,
	notConfirmed,
	printerRefused,
} from "../../domain/models/failure"
import { findInfoDialog, findSendDialog } from "../../domain/models/studio-window"
import { CuaDriver } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { answerDialog, DialogAnswer, dialogText } from "../../domain/services/screen-text"
import { type DevicePage, readElements } from "./open-device-page"
import { clickLine, listWindows, readWindow as readDialog, waitFor } from "./studio-steps"

const openDialog = (pid: number) => listWindows(pid).pipe(Effect.map(findInfoDialog))

// Studio may answer a press with a "Bambu Studio info" window whose buttons are drawn, not exposed to accessibility. The driver reads the window and presses the button that carries out the command.
export const answerConfirmation = (pid: number, kind: DeviceVerb) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const dialog = yield* waitFor(openDialog(pid), timing.dialogWait)

		if (Option.isNone(dialog)) return

		const { lines } = yield* readDialog(dialog.value)
		const answer = answerDialog(lines, kind)

		yield* DialogAnswer.$match(answer, {
			Confirm: ({ button }) => clickLine(pid, dialog.value, button),
			Refuse: ({ text, dismiss }) =>
				Effect.gen(function* () {
					if (Option.isSome(dismiss)) yield* clickLine(pid, dialog.value, dismiss.value)

					return yield* printerRefused(
						`Studio answered: ${text}`,
						"Read Studio's answer and change what it asks for, then send the command again",
						{ dialog: text },
					)
				}),
		})

		const closed = yield* waitFor(
			openDialog(pid).pipe(
				Effect.map((still) => (Option.isNone(still) ? Option.some(true) : Option.none())),
			),
			timing.dialogWait,
		)

		if (Option.isNone(closed))
			return yield* notConfirmed("Studio's confirmation stayed open after the driver answered it")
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
// A dialog left open blocks the Device tab, or would be taken for the answer to the next press.
export const refuseOpenDialog = (pid: number) =>
	Effect.gen(function* () {
		if (Option.isSome(findSendDialog(yield* listWindows(pid))))
			return yield* dialogOpen(
				"Studio shows the Send print job dialog, which blocks its other windows",
				"",
				"Send or cancel the prepared print first",
			)

		const existing = yield* openDialog(pid)

		if (Option.isSome(existing)) {
			const { lines } = yield* readDialog(existing.value)

			return yield* dialogOpen("Studio already shows a dialog", dialogText(lines))
		}
	})

export const pressControl = (command: ButtonCommand, page: DevicePage) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver

		yield* refuseOpenDialog(page.pid)

		const { press, otherwise } = labelFor(command.kind)
		const elements = yield* readElements(page.pid, page.window.window_id)
		const button = findButton(elements, press)

		if (Option.isNone(button)) {
			const shown = Option.filter(otherwise, ({ label }) =>
				Option.isSome(findButton(elements, label)),
			)

			return yield* Option.match(shown, {
				onSome: ({ label, reason }) =>
					badRequest(
						`Studio shows ${label}, so ${reason}`,
						"Read the printer's state before choosing the command",
					),
				onNone: () => controlMissing(`Studio's Device page shows no ${press} button`),
			})
		}

		if (button.value.disabled)
			return yield* printerRefused(
				`Studio shows the ${press} button greyed out`,
				"Look at Studio's Device tab for why the printer does not take the command",
			)

		yield* Option.match(button.value.index, {
			onSome: (index) => driver.pressElement(page.pid, page.window.window_id, index),
			onNone: () => controlMissing(`Studio's ${press} button cannot be pressed`),
		})

		yield* answerConfirmation(page.pid, command.kind)
	})
