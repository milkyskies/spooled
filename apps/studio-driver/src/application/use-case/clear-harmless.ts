import { Effect, Option } from "effect"
import { findOtherDialogs, type StudioWindow } from "../../domain/models/studio-window"
import { AppControls } from "../../domain/services/app-controls"
import { CuaDriver } from "../../domain/services/cua-driver"
import { DismissedDialogs } from "../../domain/services/dismissed-dialogs"
import { DriverTiming } from "../../domain/services/driver-timing"
import { isHarmless, mayBeHarmless } from "../../domain/services/harmless-dialogs"
import { dialogText, labelKey, type TextLine } from "../../domain/services/screen-text"
import { StudioBackend } from "../../domain/services/studio-backend"
import { blankFailure, DialogView, viewDialog } from "./dialog-view"
import { clickLine, listWindows, waitFor } from "./studio-steps"

const passes = 5

const isGone = (pid: number, window: StudioWindow) =>
	listWindows(pid).pipe(
		Effect.map((windows) =>
			windows.some((each) => each.window_id === window.window_id && each.is_on_screen)
				? Option.none()
				: Option.some(true),
		),
	)

// A message's only button, OK or Yes, which acknowledges it and does nothing else. Studio's load failure dialogs show one each.
const acknowledgeButton = (lines: ReadonlyArray<TextLine>) => {
	const buttons = lines.filter((line) => /^(ok|yes|no|cancel|close)$/u.test(labelKey(line.text)))
	const only = buttons.length === 1 ? buttons[0] : undefined

	return Option.fromNullishOr(
		only !== undefined && /^(ok|yes)$/u.test(labelKey(only.text)) ? only : undefined,
	)
}

// The dialog's only OK or Yes first, when it shows one, then Escape. On Linux a dialog that ignores both gets the window manager's close box. The Mac has no close box call and never gets one. Answers whether the window went.
const close = (pid: number, window: StudioWindow, lines: ReadonlyArray<TextLine>) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const { sendDialogWindow } = yield* StudioBackend
		const button = acknowledgeButton(lines)

		if (Option.isSome(button)) {
			yield* clickLine(pid, window, button.value)

			if (Option.isSome(yield* waitFor(isGone(pid, window), timing.dialogWait))) return true
		}

		yield* CuaDriver.use((driver) => driver.pressKey(pid, "escape", window.window_id))

		if (Option.isSome(yield* waitFor(isGone(pid, window), timing.dialogWait))) return true

		if (sendDialogWindow !== "named") return false

		yield* AppControls.use((controls) => controls.closeBox(pid, window.window_id))

		return Option.isSome(yield* waitFor(isGone(pid, window), timing.dialogWait))
	})

// Closes an open dialog that is on the harmless list and logs it. Answers whether it closed.
export const closeHarmless = (pid: number, window: StudioWindow, lines: ReadonlyArray<TextLine>) =>
	Effect.gen(function* () {
		if (!(yield* close(pid, window, lines))) return false

		const entry = `${window.title}: ${dialogText(lines)}`

		yield* Effect.logInfo(`Closed a harmless Studio dialog, ${entry}`)

		const tracker = yield* Effect.serviceOption(DismissedDialogs)

		if (Option.isSome(tracker)) tracker.value.closed.push(entry)

		return true
	})

// Before a command acts, closes the dialogs a stop leaves behind that report and ask nothing. It reads each candidate, closes the ones on the harmless list, lists the windows again, and stops after five passes. Every other dialog stays open for the refusal that follows. A candidate that stays black fails the command, since nobody can tell what it says. Answers the dialogs it closed as `title: text`.
export const clearHarmlessDialogs = (pid: number, main: StudioWindow) =>
	Effect.gen(function* () {
		const dismissed: Array<string> = []

		for (let pass = 0; pass < passes; pass++) {
			const candidates = findOtherDialogs(yield* listWindows(pid), main.window_id).filter(
				(window) => mayBeHarmless(window.title),
			)
			let closed = 0

			for (const window of candidates) {
				const view = yield* viewDialog(pid, window)

				if (DialogView.$is("Blank")(view)) return yield* blankFailure(view)

				const text = dialogText(view.lines)

				if (!isHarmless(window.title, text)) continue

				if (yield* closeHarmless(pid, window, view.lines)) {
					dismissed.push(`${window.title}: ${text}`)
					closed++
				}
			}

			if (closed === 0) break
		}

		return dismissed
	})
