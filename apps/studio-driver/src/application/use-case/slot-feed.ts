import { Effect, Option } from "effect"
import { findButton } from "../../domain/models/ax-element"
import type { FeedCommand } from "../../domain/models/command"
import { controlMissing, printerRefused } from "../../domain/models/failure"
import { findSlotButton } from "../../domain/services/ams-slots"
import { CuaDriver } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { type DevicePage, readElements } from "./open-device-page"
import { answerConfirmation, refuseOpenDialog } from "./press-control"

// slot-set finds its slot the same way, so the finder lives with the AMS slots.
export { findSlotButton }

const wordsFor = (command: FeedCommand) =>
	command.kind === "slot-load"
		? { label: "Load", verb: "load" as const }
		: { label: "Unload", verb: "unload" as const }

// Selects the slot on the Device tab, then presses Load or Unload and answers any confirmation. Studio loads into the nozzle the slot's AMS feeds and offers no choice of nozzle. Succeeding means the press went through; only the printer's report shows the filament moved.
export const feedSlot = (command: FeedCommand, page: DevicePage) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const timing = yield* DriverTiming
		const { label, verb } = wordsFor(command)

		yield* refuseOpenDialog(page.pid)

		const slot = findSlotButton(page.elements, command.slot)

		if (Option.isNone(slot))
			return yield* controlMissing(`Studio's Device tab shows no slot ${command.slot}`)

		yield* driver.pressElement(page.pid, page.window.window_id, slot.value)
		yield* Effect.sleep(timing.settle)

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
