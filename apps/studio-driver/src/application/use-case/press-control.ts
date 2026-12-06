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
import {
	findOtherDialogs,
	findSendDialog,
	infoDialogTitle,
} from "../../domain/models/studio-window"
import { CuaDriver } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { answerDialog, DialogAnswer, dialogText } from "../../domain/services/screen-text"
import { clearHarmlessDialogs } from "./clear-harmless"
import { readDialog } from "./dialog-view"
import { type DevicePage, readElements } from "./open-device-page"
import { clickLine, listWindows, waitFor, waitGone } from "./studio-steps"

const firstDialog = (pid: number, mainWindowId: number) =>
	listWindows(pid).pipe(
		Effect.map((windows) => Option.fromNullishOr(findOtherDialogs(windows, mainWindowId)[0])),
	)

// Studio may answer a press with a window whose buttons are drawn, not exposed to accessibility: "Bambu Studio info" on the Mac, "Cancel print" on Linux. The driver reads the window and presses the button that carries out the command. Answers whether a dialog came and was answered.
export const answerConfirmation = (pid: number, mainWindowId: number, kind: DeviceVerb) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const dialog = yield* waitFor(firstDialog(pid, mainWindowId), timing.dialogWait)

		if (Option.isNone(dialog)) return false

		const { lines } = yield* readDialog(pid, dialog.value)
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

		const closed = yield* waitGone(pid, dialog.value)

		if (Option.isNone(closed))
			return yield* notConfirmed("Studio's confirmation stayed open after the driver answered it")

		return true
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

// Closes the dialogs a stop leaves that only report, then refuses while any other dialog is open: a dialog left open blocks the Device tab, or would be taken for the answer to the next press.
export const refuseOpenDialog = (page: DevicePage) =>
	Effect.gen(function* () {
		const pid = page.pid

		yield* clearHarmlessDialogs(pid, page.window)

		const windows = yield* listWindows(pid)

		if (Option.isSome(findSendDialog(windows)))
			return yield* dialogOpen(
				"Studio shows the Send print job dialog, which blocks its other windows",
				"",
				"Send or cancel the prepared print first",
			)

		const existing = findOtherDialogs(windows, page.window.window_id)[0]

		if (existing !== undefined) {
			const { lines } = yield* readDialog(pid, existing)

			return yield* dialogOpen(
				existing.title === infoDialogTitle
					? "Studio already shows a dialog"
					: `Studio already shows a dialog: ${existing.title}`,
				dialogText(lines),
			)
		}
	})

// After Yes to Cancel print, the Device page shows no enabled Stop button once Studio took the stop.
const waitForStopped = (page: DevicePage) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const stopped = yield* waitFor(
			readElements(page.pid, page.window.window_id).pipe(
				Effect.map((elements) =>
					Option.match(findButton(elements, "Stop"), {
						onNone: () => Option.some(true),
						onSome: (button) => (button.disabled ? Option.some(true) : Option.none()),
					}),
				),
			),
			timing.stopWait,
		)

		if (Option.isNone(stopped))
			return yield* notConfirmed(
				"Studio still shows the print running after the driver answered Yes to Cancel print",
			)
	})

// Presses the button for one command on the open Device page and answers any confirmation. Succeeding means the click went through, not that the printer obeyed. A stop is the exception: it waits for Studio to show the print stopped.
export const pressControl = (command: ButtonCommand, page: DevicePage) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver

		yield* refuseOpenDialog(page)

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

		const answered = yield* answerConfirmation(page.pid, page.window.window_id, command.kind)

		if (answered && command.kind === "stop") yield* waitForStopped(page)
	})
