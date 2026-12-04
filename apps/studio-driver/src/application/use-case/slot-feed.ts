import { Effect, Option } from "effect"
import { findButton } from "../../domain/models/ax-element"
import type { FeedCommand } from "../../domain/models/command"
import { controlMissing, dialogOpen, printerRefused } from "../../domain/models/failure"
import type { StudioWindow } from "../../domain/models/studio-window"
import { CuaDriver } from "../../domain/services/cua-driver"
import { type DevicePage, readElements } from "./open-device-page"
import { answerConfirmation, refuseOpenDialog } from "./press-control"
import { findSlotButton, pressSlot, settingTitle } from "./slot-button"
import { waitGone } from "./studio-steps"

// Escape closes Materials Setting without sending anything, and the slot stays selected, as seen on the real Device tab.
const closeSetting = (pid: number, setting: StudioWindow) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver

		yield* driver.pressKey(pid, "escape")

		if (Option.isNone(yield* waitGone(pid, setting)))
			return yield* dialogOpen(
				`Selecting the slot opened Studio's ${settingTitle}, and Escape did not close it`,
				"",
				`Close ${settingTitle} in Studio, then send the command again`,
			)
	})

const wordsFor = (command: FeedCommand) =>
	command.kind === "slot-load"
		? { label: "Load", verb: "load" as const }
		: { label: "Unload", verb: "unload" as const }

// Selects the slot on the Device tab, then presses Load or Unload and answers any confirmation. Studio loads into the nozzle the slot's AMS feeds and offers no choice of nozzle. Succeeding means the press went through; only the printer's report shows the filament moved.
export const feedSlot = (command: FeedCommand, page: DevicePage) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const { label, verb } = wordsFor(command)

		yield* refuseOpenDialog(page.pid)

		const slot = findSlotButton(page.elements, command.slot)

		if (Option.isNone(slot))
			return yield* controlMissing(`Studio's Device tab shows no slot ${command.slot}`)

		const setting = yield* pressSlot(page.pid, page.window, slot.value)

		if (Option.isSome(setting)) yield* closeSetting(page.pid, setting.value)

		const button = findButton(yield* readElements(page.pid, page.window.window_id), label)

		if (Option.isNone(button))
			return yield* controlMissing(`Studio's Device tab shows no ${label} button`)

		if (button.value.disabled)
			return yield* printerRefused(
				Option.match(button.value.help, {
					onNone: () => `Studio shows ${label} greyed out for ${command.slot}`,
					onSome: (help) => `Studio shows ${label} greyed out for ${command.slot}: ${help}`,
				}),
				"Look at Studio's Device tab for why the printer does not take the command",
			)

		yield* Option.match(button.value.index, {
			onSome: (index) => driver.pressElement(page.pid, page.window.window_id, index),
			onNone: () => controlMissing(`Studio's ${label} button cannot be pressed`),
		})

		yield* answerConfirmation(page.pid, verb)
	})
